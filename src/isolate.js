// Runs inside the build guide page. Shows only the section whose <h2> matches,
// and hides the site header, sidebars, ads and everything else.
// It finds sections by their heading text, not by CSS class names, because
// the site's class names are generated and change between deploys.
// On Maxroll a section is not one element: the heading's wrapper is followed by
// sibling blocks (description, planner, notes) up to the next heading, and the
// planner (skill tree, Paragon board) is only mounted once it scrolls into view.
(function () {
  if (window.__dovApply) return;

  const HIDE = 'data-dov-hidden';
  let current = null;
  let observer = null;
  let pending = null;

  const norm = s => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();

  function headings() {
    return [...document.querySelectorAll('h2')];
  }

  // Climb from the heading to the biggest ancestor that holds only this one <h2>.
  function wrapperFor(h) {
    let el = h;
    while (el.parentElement && el.parentElement !== document.body &&
           el.parentElement.querySelectorAll('h2').length === 1) {
      el = el.parentElement;
    }
    return el;
  }

  // The heading's wrapper plus the siblings after it, up to the next heading.
  function sectionNodes(h) {
    const w = wrapperFor(h);
    const nodes = [w];
    for (let n = w.nextElementSibling; n && !n.querySelector('h2') && n.tagName !== 'H2'; n = n.nextElementSibling) {
      nodes.push(n);
    }
    return nodes;
  }

  // An empty placeholder means the planner hasn't been mounted yet.
  function needsMount(nodes) {
    return nodes.some(n => (n.matches('.d4t-embed-host') && !n.childElementCount) ||
      [...n.querySelectorAll('.d4t-embed-host')].some(e => !e.childElementCount));
  }

  // Smallest element that contains every listed node.
  function commonAncestor(nodes) {
    if (!nodes.length) return null;
    let a = nodes[0];
    while (a && !nodes.every(n => a.contains(n))) a = a.parentElement;
    return a;
  }

  function clear() {
    document.querySelectorAll('[' + HIDE + ']').forEach(el => {
      el.style.removeProperty('display');
      el.removeAttribute(HIDE);
    });
  }

  function hide(el) {
    if (!el || el.hasAttribute(HIDE)) return;
    el.setAttribute(HIDE, '');
    el.style.setProperty('display', 'none', 'important');
  }

  // Hide every sibling of the kept nodes and of each of their ancestors, up to <body>.
  function isolate(keep) {
    const nodes = Array.isArray(keep) ? keep : [keep];
    const parent = nodes[0].parentElement;
    for (const sib of parent.children) {
      if (!nodes.includes(sib) && !['SCRIPT', 'STYLE', 'LINK'].includes(sib.tagName)) hide(sib);
    }
    let el = parent;
    while (el && el !== document.body && el.parentElement) {
      for (const sib of el.parentElement.children) {
        if (sib !== el && !['SCRIPT', 'STYLE', 'LINK'].includes(sib.tagName)) hide(sib);
      }
      el = el.parentElement;
    }
  }

  function render() {
    if (!current) return;
    if (observer) observer.disconnect();
    current.keep = null;
    clear();

    const hs = headings();
    let ok = false;
    if (current.heading === '*') {
      const skip = (current.hideInAll || []).map(norm);
      const keepHs = hs.filter(h => !skip.includes(norm(h.textContent)));
      const root = commonAncestor(keepHs);
      if (root) {
        isolate(root);
        hs.filter(h => skip.includes(norm(h.textContent))).forEach(h => sectionNodes(h).forEach(hide));
        ok = true;
      }
    } else {
      const h = hs.find(x => norm(x.textContent) === norm(current.heading));
      if (h) {
        const nodes = sectionNodes(h);
        // Let the site mount the planner first: scroll it into view with the
        // page intact, then isolate once it has appeared (the observer re-runs us).
        if (needsMount(nodes) && (current.mountTries || 0) < 8) {
          current.mountTries = (current.mountTries || 0) + 1;
          nodes[nodes.length - 1].scrollIntoView({ block: 'center' });
          nodes.find(n => needsMount([n]))?.scrollIntoView({ block: 'center' });
          showNotice(null);
          watch();
          clearTimeout(pending);
          pending = setTimeout(render, 700);
          return;
        }
        if (!current.mounted) { current.mounted = true; current.scrollTop = true; }
        current.keep = nodes;
        isolate(nodes);
        const sec = { querySelectorAll: q => nodes.flatMap(n => [n, ...n.querySelectorAll(q)].filter(e => e.matches(q))) };
        ok = true;
        // Match the variant picked in the overlay (Push, Speed Farm...), once.
        if (current.variant && !current.variantDone) {
          current.variantDone = true;
          // The variant list may sit outside the section, so look there too.
          const want = norm(current.variant);
          const leaf = root => [...root.querySelectorAll('span,button,div,a,li')]
            .find(e => e.childElementCount === 0 && norm(e.textContent) === want);
          const el = leaf(sec) || leaf(document);
          if (el) (el.closest('button,[role=tab],[role=button]') || el).click();
        }
      }
    }

    document.documentElement.style.setProperty('scroll-behavior', 'auto');
    if (current.scrollTop !== false) window.scrollTo(0, 0);
    current.scrollTop = false;

    showNotice(ok ? null : 'Could not find "' + current.heading + '" on this page yet. If it never shows, the heading name may have changed: edit sections in settings.json.');
    watch();
  }

  function showNotice(text) {
    let n = document.getElementById('__dov_notice');
    if (!text) { if (n) n.remove(); return; }
    if (!n) {
      n = document.createElement('div');
      n.id = '__dov_notice';
      n.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:2147483647;padding:10px 12px;' +
        'background:#3a1712;color:#f3d9c4;border:1px solid #8a3a28;border-radius:6px;font:13px/1.4 system-ui,sans-serif';
      document.body.appendChild(n);
    }
    n.textContent = text;
  }

  // React re-renders can bring hidden parts back or add the section late.
  function watch() {
    observer = new MutationObserver(records => {
      // Changes inside the shown section (hovering the board, clicking nodes)
      // don't need a re-isolate; only changes elsewhere on the page do.
      const keep = current && current.keep;
      if (keep && records.every(r => keep.some(k => k.contains(r.target)))) return;
      clearTimeout(pending);
      pending = setTimeout(render, 400);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  window.__dovApply = function (opts) {
    current = { ...opts, scrollTop: true };
    render();
  };
})();
