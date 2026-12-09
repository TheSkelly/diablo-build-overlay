// Runs inside Maxroll's endgame tier list page and returns the builds in each tier.
(function () {
  const heads = [...document.querySelectorAll('h2,h3,h4')].filter(h => /^\s*[A-Z]\s*Tier Builds\s*$/i.test(h.textContent));
  if (!heads.length) return { error: 'Could not find the tiers on the Maxroll tier list page.' };
  const CLASSES = ['Barbarian', 'Druid', 'Necromancer', 'Rogue', 'Sorcerer', 'Spiritborn', 'Paladin', 'Warlock'];
  const guessClass = (name, img) => {
    const s = (name + ' ' + img).toLowerCase();
    if (/\bsorc/.test(s)) return 'Sorcerer';
    if (/\bnecro/.test(s)) return 'Necromancer';
    if (/\bbarb/.test(s)) return 'Barbarian';
    return CLASSES.find(c => s.includes(c.toLowerCase())) || '';
  };
  const tiers = heads.map(h => {
    let sec = h;
    while (sec.parentElement && sec.parentElement.querySelectorAll('h2,h3,h4').length === 1) sec = sec.parentElement;
    const seen = new Set();
    const builds = [...sec.querySelectorAll('a[href*="/d4/build-guides/"]')].map(a => {
      const href = new URL(a.getAttribute('href'), location.href).href.split('#')[0].split('?')[0];
      if (seen.has(href)) return null;
      seen.add(href);
      const img = a.querySelector('img');
      const name = (a.querySelector('span') || a).textContent.replace(/Open Guide/i, '').trim();
      return { name, url: href, className: guessClass(name, img ? img.src : '') };
    }).filter(Boolean);
    return { tier: h.textContent.trim().charAt(0).toUpperCase(), builds };
  });
  return { tiers, fetchedAt: Date.now(), title: document.title };
})();
