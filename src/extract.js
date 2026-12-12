// Runs inside a Maxroll Diablo IV build guide page and returns a tidy copy of the
// build: gear, talisman, skills, Paragon, mercenary and the guide notes, for each
// build variant. The page carries the planner profile (game ids), and Maxroll's own
// game data file turns those ids into names. If Maxroll changes how the page stores
// this, it returns { error } and the overlay offers the page itself instead.
(async function () {
  // ---- find the planner profile in the page data ----
  const rc = window.__remixContext;
  if (!rc || !rc.state || !rc.state.loaderData) return { error: 'The page has no build data yet.' };
  let post = null;
  for (const v of Object.values(rc.state.loaderData)) {
    if (v && v.post && Array.isArray(v.post.gutenbergBlock)) { post = v.post; break; }
  }
  const block = post && post.gutenbergBlock.find(b => b && b.plannerProfile);
  if (!block) return { error: 'This page has no Maxroll build planner. Pick a build guide from the Builds tab.' };
  const prof = block.plannerProfile;
  const d = typeof prof.data === 'string' ? JSON.parse(prof.data) : prof.data;

  // ---- load Maxroll's game data (names for every id) ----
  const urls = performance.getEntriesByType('resource').map(e => e.name);
  const pick = re => urls.find(u => re.test(u));
  const base = 'https://assets-ng.maxroll.gg/d4-tools/game/';
  const [g, t] = await Promise.all([
    fetch(pick(/d4-tools\/game\/data\.min\.json/) || base + 'data.min.json').then(r => r.json()),
    fetch(pick(/d4-tools\/game\/data\.enus\.json/) || base + 'data.enus.json').then(r => r.json())
  ]);

  const affixByNid = {};
  for (const [k, v] of Object.entries(g.affixes)) affixByNid[v.id] = k;
  const skillById = {};
  for (const [k, v] of Object.entries(g.skills)) skillById[v.id] = k;
  const ELEMENTS = ['Physical', 'Fire', 'Lightning', 'Cold', 'Poison', 'Shadow'];

  // Strip Maxroll's markup and number placeholders: "+[{value}|1|] Maximum Life" -> "+# Maximum Life".
  const clean = s => String(s || '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\\[[^\]]*\\\]/g, '')
    .replace(/[+x]?\[[^\]]*\]%?/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
  const shortAffix = s => {
    let r = s.replace(/^[#+x\s]+/, '').trim();
    if (/^to /.test(r)) r = 'Ranks ' + r;
    return r.replace(/^[\s,.:]+/, '');
  };

  // Maxroll serves every game icon as its own image, named by the icon id.
  const ICON = id => id ? 'https://assets-ng.maxroll.gg/d4-tools/images/webp/' + id + '.webp' : null;
  const firstIcon = arr => Array.isArray(arr) ? arr.find(x => x) : arr;
  const skillIcon = key => ICON(g.skills[key] && firstIcon(g.skills[key].icons));
  // Paladin oath: the skill has no icon of its own; Maxroll shows its last buff icon (checked on Juggernaut).
  const skillIconSet = new Set((g.icons && g.icons.skills) || []);
  const oathOf = p => {
    if (!p.oath || !g.skills[p.oath]) return null;
    const sk = g.skills[p.oath];
    const icons = (sk.buffs || []).map(b => b.icon).filter(i => i && skillIconSet.has(i));
    const buffIcon = icons[icons.length - 1];
    const name = (t.skills[p.oath] && t.skills[p.oath].name) || String(p.oath).replace(/^[A-Za-z]+_Oath_/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
    return { name, icon: ICON(firstIcon(sk.icons) || buffIcon),
      desc: safe(() => clean(t.skills[p.oath].desc)) };
  };
  const safe = (fn, fallback = null) => { try { return fn(); } catch { return fallback; } };

  const skillName = key => (t.skills[key] && t.skills[key].name) ||
    String(key || '').replace(/^[A-Za-z]+_/, '').replace(/([a-z])([A-Z])/g, '$1 $2');

  function affixText(nid) {
    const key = affixByNid[nid];
    if (!key) return null;
    const a = g.affixes[key];
    const tt = t.affixes[key] || {};
    if (tt.desc) return { power: clean(tt.desc) };
    const parts = (a.attributes || []).map(at => {
      const an = (g.attributes[at.id] || {}).name || '';
      const pKey = at.param != null && at.param !== -1 ? skillById[at.param] : null;
      const desc = (pKey && t.attributeDescriptions[an + '#' + pKey]) || t.attributeDescriptions[an];
      if (!desc) return null;
      let txt = shortAffix(clean(String(desc).replace(/\{value1\}/g, pKey ? skillName(pKey) : '')));
      if (/^Resistance$/i.test(txt) && at.param >= 0 && at.param < ELEMENTS.length) txt = ELEMENTS[at.param] + ' Resistance';
      // Category ranks ("SkillRankBonus_Rogue_Category_Cutthroat") read "Ranks to Skills" without the category.
      const cat = /^Ranks to Skills$/i.test(txt) && key.match(/SkillRankBonus_[A-Za-z]+_(?:Category_)?([A-Za-z]+)/);
      if (cat) txt = 'Ranks to ' + cat[1].replace(/([a-z])([A-Z])/g, '$1 $2') + ' Skills';
      return txt;
    }).filter(Boolean);
    return parts.length ? { text: [...new Set(parts)].join(' / ') } : null;
  }

  const aspectName = nid => {
    const key = affixByNid[nid];
    const tt = (key && t.affixes[key]) || {};
    if (tt.prefix) return tt.prefix + ' Aspect';
    if (tt.suffix) return 'Aspect ' + tt.suffix;
    return null;
  };

  const SLOT_LABEL = { ChestArmor: 'Chest Armor', Legs: 'Pants', HoradricSeal: 'Seal', OffHandTotem: 'Offhand', Focus: 'Offhand' };
  const COLORS = { 1: '#e08a3c', 2: '#dca779', 3: '#60d34f', 4: '#cda1d8' };

  function item(slot, idx) {
    const it = d.items[idx];
    if (!it || !it.id) return null;
    const gi = g.items[it.id] || {};
    const ti = t.items[it.id] || {};
    const type = gi.type || '';
    const magic = gi.magicType;
    const aspects = (it.aspects || []).map(a => aspectName(a.nid)).filter(Boolean);
    const isTal = /Charm|Seal/i.test(type);
    let kind = magic === 2 ? (it.mythic ? 'Mythic' : 'Unique') : magic === 1 ? 'Aspect' : magic === 3 ? 'Set' : magic === 4 ? 'Mythic' : 'Item';
    if (/Seal/i.test(type)) kind = 'Seal';
    if (/^Runeword_/.test(it.id)) kind = 'Runeword';
    const baseName = ti.name || it.name || it.id;
    const name = (magic === 1 && aspects.length) ? aspects.join(' + ') : baseName;

    const affixes = [];
    let power = null;
    for (const e of (it.explicits || [])) {
      const r = affixText(e.nid);
      if (!r) continue;
      if (r.power) { power = power || r.power; continue; }
      affixes.push({ name: r.text, greater: !!e.greater });
    }
    const list = arr => (arr || []).map(e => affixText(e.nid)).filter(r => r && r.text).map(r => ({ name: r.text }));
    const horadric = it.horadric ? affixText(it.horadric.nid) : null;
    const aspectPowers = magic === 1 ? (it.aspects || []).map(a => safe(() => affixText(a.nid))).filter(r => r && r.power).map(r => r.power) : [];
    return {
      iid: Number(idx),  // index in the planner's item list; Maxroll's tooltips are keyed by it
      aspectPowers,
      slot: String(slot),
      slotName: isTal ? (kind === 'Seal' ? 'Seal' : 'Charm') : (SLOT_LABEL[type] || type.replace(/([a-z])([A-Z])/g, '$1 $2') || 'Slot ' + slot),
      type,
      base: magic === 1 && aspects.length ? baseName : null,
      name,
      kind,
      color: COLORS[magic] || null,
      icon: ICON(gi.image),
      affixes,
      implicits: list(it.implicits),
      tempers: list(it.tempered),
      special: horadric ? [{ name: horadric.text || horadric.power }] : [],
      power,
      charmStats: [],
      gems: (it.sockets || []).filter(Boolean).map(s => {
        const gs = g.items[s] || {}, ts = t.items[s] || {};
        const rune = /Rune$/.test(gs.type || '');
        return { name: ts.name || s, icon: ICON(gs.image), rune, runeKind: rune ? (/Condition/.test(gs.type) ? 'Condition' : 'Effect') : null,
          desc: rune ? safe(() => clean(ts.rune && ts.rune.desc)) : null };
      })
    };
  }

  function skillsOf(p) {
    const cls = t.classes[p.class] && t.classes[p.class].nameMale;
    const tree = g.skillTrees[cls] || g.skillTrees[cls + '_NEW'] || { nodes: [] };
    const nodeById = {};
    for (const n of tree.nodes) nodeById[n.id] = n;
    const steps = (p.skillTree && p.skillTree.steps) || [];
    const data = (steps[steps.length - 1] || {}).data || [];
    const nodeName = id => {
      const n = nodeById[id];
      if (!n) return null;
      const r = g.skillTreeRewards[n.rewardId];
      if (!r) return n.rewardId;
      const baseN = skillName(r.power);
      if (r.type === 1 && r.mod != null) {
        const gm = (g.skills[r.power] && g.skills[r.power].mods) || [];
        const i = gm.findIndex(m => m.id === r.mod);
        const tm = t.skills[r.power] && t.skills[r.power].mods && t.skills[r.power].mods[i];
        return tm && tm.name ? `${baseN}: ${tm.name}` : baseN;
      }
      return baseN;
    };
    const order = [];
    for (const id of data) {
      const name = nodeName(id);
      if (!name) continue;
      const last = order[order.length - 1];
      if (last && last.name === name) { last.to++; continue; }
      const at = order.length ? order[order.length - 1].to + 1 : 1;
      order.push({ name, from: at, to: at });
    }
    const nodeIcon = id => {
      const n = nodeById[id];
      const r = n && g.skillTreeRewards[n.rewardId];
      return r ? skillIcon(r.power) : null;
    };
    const iconFor = {};
    for (const id of data) { const nm = nodeName(id); if (nm && !iconFor[nm]) iconFor[nm] = nodeIcon(id); }
    const pts = {};
    for (const id of data) pts[id] = (pts[id] || 0) + 1;
    const totals = {};
    for (const o of order) {
      totals[o.name] = totals[o.name] || { name: o.name, icon: iconFor[o.name] || null, ranks: 0, first: o.from };
      totals[o.name].ranks += o.to - o.from + 1;
    }
    const sp = p.specialization && t.skills[p.specialization];
    return {
      treeClass: tree.nodes.length ? cls : null,
      treePoints: pts,
      bar: (p.skillBar || []).filter(Boolean).map((k, i) => ({ position: i + 1, name: skillName(k), icon: skillIcon(k), description: clean((t.skills[k] || {}).desc).slice(0, 300) })),
      spec: sp ? [{ name: sp.name, icon: skillIcon(p.specialization), description: clean(sp.desc) }] : [],
      order,
      totals: Object.values(totals).sort((a, b) => a.first - b.first),
      points: order.length ? order[order.length - 1].to : 0
    };
  }

  function paragonOf(p) {
    const steps = (p.paragon && p.paragon.steps) || [];
    const last = steps[steps.length - 1];
    const boards = ((last && last.data && last.data.boards) || []).map((b, i) => ({
      n: i + 1,
      board: (t.paragonBoards[b.id] && t.paragonBoards[b.id].name) || b.id,
      glyph: b.glyph ? ((t.paragonGlyphs[b.glyph] && t.paragonGlyphs[b.glyph].name) || b.glyph) : null,
      glyphId: b.glyph || null,
      glyphIcon: null,
      glyphLevel: b.glyphLevel || null,
      rotation: ((b.rotation || 0) % 4) * 90,
      nodes: Object.keys(b.nodes || {}).length,
      id: b.id,
      x: (b.position && b.position.x) || 0,
      y: (b.position && b.position.y) || 0,
      rot: (b.rotation || 0) % 4,
      sel: Object.keys(b.nodes || {}).map(Number)
    }));
    for (const b of boards) usedBoards.add(b.id);
    return { boards, nodes: boards.reduce((n, b) => n + b.nodes, 0), stages: steps.map(s => s.name).filter(Boolean) };
  }

  function mercOf(p) {
    const m = p.mercenary;
    if (!m || !m.id) return null;
    const mName = id => (t.mercenaries[id] && t.mercenaries[id].name) || String(id || '').replace(/^MercenaryClass_/, '');
    const tree = g.skillTrees['Mercenary_' + m.id.replace(/^MercenaryClass_/, '')] || { nodes: [] };
    const byId = {};
    for (const n of tree.nodes) byId[n.id] = n;
    const skills = (m.tree || []).map(id => {
      const n = byId[id];
      const r = n && g.skillTreeRewards[n.rewardId];
      return r ? skillName(r.power) : null;
    }).filter(Boolean);
    const sup = m.supportSkills || [];
    return {
      primary: mName(m.id),
      skills: [...new Set(skills)],
      reinforcement: m.support ? mName(m.support) : null,
      reinforcementSkill: sup[0] ? skillName(sup[0]) : null,
      trigger: sup[1] ? 'When you cast ' + skillName(sup[1]) : null
    };
  }

  const notesOf = p => {
    const w = p.widgetNotes || {};
    const r = k => (w[k] && w[k].root) ? w[k].root : null;
    return { gear: r('equipment'), talisman: null, skills: r('skills'), paragon: r('paragon'), merc: r('mercenary') };
  };

  const ORDER = ['Helm', 'ChestArmor', 'Gloves', 'Legs', 'Boots', 'Amulet', 'Ring'];
  const rank = it => {
    const i = ORDER.indexOf(it.type);
    return i < 0 ? 100 + Number(it.slot) : i * 100 + Number(it.slot);
  };

  const usedBoards = new Set();
  const usedTrees = new Set();
  const variants = d.profiles.map((p, i) => ({ p, i })).filter(x => !x.p.hidden).map(({ p, i }) => {
    const all = Object.entries(p.items || {}).map(([slot, idx]) => item(slot, idx)).filter(Boolean);
    const isTal = x => x.slotName === 'Seal' || x.slotName === 'Charm';
    return {
      id: String(i),
      title: p.name,
      description: null,
      gear: all.filter(x => !isTal(x)).sort((a, b) => rank(a) - rank(b)),
      talisman: all.filter(isTal).sort((a, b) => (b.kind === 'Seal') - (a.kind === 'Seal')),
      skills: skillsOf(p),
      paragon: paragonOf(p),
      merc: mercOf(p),
      oath: safe(() => oathOf(p)),
      notes: notesOf(p)
    };
  });
  if (!variants.length) return { error: 'This guide has no build variants.' };
  for (const v of variants) if (v.skills.treeClass) usedTrees.add(v.skills.treeClass);

  // Paragon boards as 21x21 grids, one letter per square:
  // . empty, n normal, m magic, r rare, l legendary, s glyph socket, g gate, o start.
  const nodeCode = name => {
    if (!name) return '.';
    if (/Gate/i.test(name)) return 'g';
    if (/Socket/i.test(name)) return 's';
    if (/^StartNode/i.test(name)) return 'o';
    const pn = g.paragonNodes[name];
    const r = pn ? pn.rarity : (/Legendary/i.test(name) ? 4 : /Rare/i.test(name) ? 3 : /Magic/i.test(name) ? 2 : 0);
    return r >= 4 ? 'l' : r === 3 ? 'r' : r >= 1 ? 'm' : 'n';
  };
  // Every distinct Paragon node used, with its name, icon and stat lines (for tooltips).
  const pnodes = [], pIndex = {};
  // Formulas are lists like [{ power: 0, formula: "5" }]; Paragon ones are plain numbers.
  const formulaValue = f => {
    const fv = g.attributeFormulas && g.attributeFormulas[f];
    const raw = Array.isArray(fv) ? fv[0] && fv[0].formula : fv;
    if (typeof raw === 'number') return raw;
    if (typeof raw === 'string' && /^-?[\d.]+$/.test(raw.trim())) return Number(raw);
    return null;
  };
  const round = v => String(Math.round(v * 10) / 10);
  // Put the value into the first [..] placeholder: "[{value}|%|]" is a percent of a fraction.
  const fillValue = (desc, v) => String(desc).replace(/\[[^\]]*\]/, tok => /%/.test(tok) ? round(Math.abs(v) <= 1 ? v * 100 : v) + '%' : round(v));
  const nodeRef = nm => {
    if (!nm) return -1;
    if (pIndex[nm] != null) return pIndex[nm];
    const pn = g.paragonNodes[nm] || {};
    const tn = (t.paragonNodes && t.paragonNodes[nm]) || {};
    const k = nodeCode(nm);
    const lines = safe(() => (pn.attributes || []).map(a => {
      const an = (g.attributes[a.id] || {}).name || '';
      const d = t.attributeDescriptions[an];
      if (!d) return null;
      const v = formulaValue(a.formula);
      return clean(v != null ? fillValue(d, v) : d);
    }).filter(Boolean), []);
    const fallbackName = { n: 'Normal node', m: 'Magic node', r: 'Rare node', l: 'Legendary node', s: 'Glyph socket', g: 'Board attachment gate', o: 'Starting node' }[k];
    pnodes.push({
      k,
      name: tn.name || fallbackName,
      icon: ICON(firstIcon(pn.iconMask || pn.icon || pn.image)),
      lines: [...new Set(lines)],
      desc: safe(() => clean((pn.power && t.skills[pn.power] && t.skills[pn.power].desc) || tn.desc || '')) || null
    });
    return (pIndex[nm] = pnodes.length - 1);
  };
  const glyphs = {};
  for (const v of variants) for (const b of v.paragon.boards) {
    if (!b.glyphId || glyphs[b.glyphId]) continue;
    const gg = (g.paragonGlyphs && g.paragonGlyphs[b.glyphId]) || {};
    const tg = (t.paragonGlyphs && t.paragonGlyphs[b.glyphId]) || {};
    const gdesc = safe(() => (gg.affixes || []).map(a => t.paragonGlyphAffixes[a] && t.paragonGlyphAffixes[a].desc).filter(Boolean).map(clean), []);
    glyphs[b.glyphId] = { name: tg.name || b.glyph, desc: gdesc.length ? gdesc.join('\n') : (tg.desc ? clean(tg.desc) : null), icon: ICON(firstIcon(gg.icon || gg.image)), rarity: gg.rarity || null };
  }

  const boards = {};
  for (const id of usedBoards) {
    const gb = g.paragonBoards[id];
    if (!gb || !gb.nodes) continue;
    const tb = t.paragonBoards[id] || {};
    let legendary = null;
    for (const nm of gb.nodes) {
      if (nm && nodeCode(nm) === 'l') { legendary = (t.paragonNodes && t.paragonNodes[nm] && t.paragonNodes[nm].name) || null; break; }
    }
    boards[id] = { width: gb.width || 21, grid: gb.nodes.map(nodeCode).join(''), cells: gb.nodes.map(nodeRef), name: tb.name || id, legendary };
  }

  // Skill tree layout for the class (positions, links, what each node is).
  const trees = {};
  for (const cls of usedTrees) {
    const tr = g.skillTrees[cls] || g.skillTrees[cls + '_NEW'];
    if (!tr) continue;
    trees[cls] = {
      nodes: tr.nodes.map(n => {
        const r = g.skillTreeRewards[n.rewardId];
        const kind = !r ? 'hub' : r.type === 0 ? 'skill' : 'mod';
        let name = null;
        if (r) {
          name = skillName(r.power);
          if (r.type === 1 && r.mod != null) {
            const gm = (g.skills[r.power] && g.skills[r.power].mods) || [];
            const i = gm.findIndex(m => m.id === r.mod);
            const tm = t.skills[r.power] && t.skills[r.power].mods && t.skills[r.power].mods[i];
            if (tm && tm.name) name += ': ' + tm.name;
          }
        }
        let icon = null, desc = null;
        if (r && kind === 'skill') {
          icon = skillIcon(r.power);
          desc = safe(() => clean(t.skills[r.power].desc));
        } else if (r) {
          const gm = (g.skills[r.power] && g.skills[r.power].mods) || [];
          const i = gm.findIndex(m => m.id === r.mod);
          icon = ICON(i >= 0 && firstIcon(gm[i].icons)) || skillIcon(r.power);
          desc = safe(() => clean(t.skills[r.power].mods[i].desc));
        }
        const passive = !!(r && kind === 'skill' && g.skills[r.power] && /passive/i.test(String(g.skills[r.power].primaryTag || '') + ' ' + (g.skills[r.power].tags || []).join(' ')));
        return { id: n.id, x: Math.round(n.pos.x), y: Math.round(n.pos.y), kind: passive ? 'passive' : kind, name, icon, desc, max: r && r.ranks ? r.ranks : (kind === 'skill' ? 5 : 1) };
      }),
      // Connections name nodes by their place in the list, not by id.
      links: tr.connections.filter(c => tr.nodes[c.node1] && tr.nodes[c.node2])
        .map(c => [tr.nodes[c.node1].id, tr.nodes[c.node2].id, (c.corners || []).map(p => [Math.round(p.x), Math.round(p.y)])])
    };
  }

  const active = d.profiles[d.activeProfile];
  const startVariant = active && !active.hidden ? Math.max(0, variants.findIndex(v => v.title === active.name)) : 0;

  const seo = post.seo || {};
  return {
    source: 'maxroll',
    title: post.title || prof.name,
    author: (post.author && post.author.name) || null,
    updatedAt: post.modifiedIso || null,
    className: prof.class || null,
    overview: seo.metaDesc ? { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text: seo.metaDesc }] }] } : null,
    strengths: null,
    weaknesses: null,
    faq: null,
    changelog: null,
    startVariant,
    boards,
    pnodes,
    glyphs,
    trees,
    variants
  };
})();
