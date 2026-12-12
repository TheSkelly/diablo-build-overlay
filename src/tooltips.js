// Runs inside the Maxroll guide page (hidden window). Collects Maxroll's own item
// tooltips, exactly as the site draws them, for every item of every build variant.
// It opens each tooltip through the planner's hover handler and reads the HTML it
// renders. Returns { tips: { <profile item index>: html } }.
(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const SLOT = '[class*="equipment_Slot__"]';
  const fiber = el => el[Object.keys(el).find(k => k.startsWith('__reactFiber'))];
  const props = el => el[Object.keys(el).find(k => k.startsWith('__reactProps'))] || {};
  const slots = () => [...document.querySelectorAll(SLOT)].filter(el => props(el).onPointerEnter);

  // The equipment planner may only appear once its section is on screen.
  if (!slots().length) {
    const head = document.getElementById('equipment-header') || [...document.querySelectorAll('h2')].find(h => /equipment/i.test(h.textContent));
    if (head) { document.documentElement.style.setProperty('scroll-behavior', 'auto'); head.scrollIntoView({ block: 'start' }); }
    for (let i = 0; i < 40 && !slots().length; i++) await sleep(250);
    window.scrollTo(0, 0);
  }
  if (!slots().length) return { tips: {}, error: 'no equipment planner on the page' };

  const itemIndex = el => {
    let f = fiber(el);
    for (let i = 0; i < 6 && f; i++, f = f.return) {
      const p = f.memoizedProps;
      if (p && p.slot != null && typeof p.id === 'number') return p.id;
    }
    return null;
  };

  // The variant tabs of the planner section that holds the gear.
  let section = slots()[0];
  while (section && !(section.querySelector && section.querySelector('[class*="VariantBar__tab"]'))) section = section.parentElement;
  const tabs = section ? [...section.querySelectorAll('[class*="VariantBar__tab"]')] : [];
  const active = tabs.find(t => /_active/.test(t.className));

  const tips = {};
  const grab = async () => {
    for (const el of slots()) {
      const id = itemIndex(el);
      if (id == null || tips[id]) continue;
      const p = props(el);
      const ev = { currentTarget: el, target: el, pointerType: 'mouse', clientX: 0, clientY: 0, nativeEvent: new PointerEvent('pointerenter'), preventDefault() {}, stopPropagation() {} };
      try {
        p.onPointerEnter(ev);
        let tip = null;
        for (let i = 0; i < 10 && !(tip = document.querySelector('.d4t-GameTooltip')); i++) await sleep(30);
        if (tip) tips[id] = tip.outerHTML;
      } catch {}
      try { p.onPointerLeave(ev); } catch {}
      await sleep(20);
    }
  };

  if (!tabs.length) await grab();
  for (const t of tabs) {
    t.click();
    await sleep(350);
    await grab();
  }
  if (active) active.click();
  return { tips };
})()
