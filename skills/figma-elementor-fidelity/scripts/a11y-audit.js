// WCAG 2.1 AA DOM audit for one rendered page. Paste in DevTools or run via a
// browser tool's evaluate (Playwright / chrome-devtools / Claude in Chrome).
// Returns { counts, issues[] } — one entry per finding with a selector hint.
(() => {
  const issues = [];
  const hint = (el) => el.id ? `#${el.id}` :
    el.tagName.toLowerCase() + (el.classList[0] ? `.${[...el.classList].slice(0, 2).join('.')}` : '');
  const add = (rule, el, detail = '') => issues.push({ rule, el: el ? hint(el) : 'document', detail });
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const name = (el) => (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') ||
    el.getAttribute('title') || el.textContent.trim() ||
    [...el.querySelectorAll('img[alt]')].map((i) => i.alt).join('') ||
    (el.querySelector('svg title')?.textContent ?? '')).trim();

  if (!document.documentElement.lang) add('html-lang', null);
  for (const lm of ['main', 'header', 'footer', 'nav'])
    if (!document.querySelector(`${lm}, [role="${lm === 'header' ? 'banner' : lm === 'footer' ? 'contentinfo' : lm === 'nav' ? 'navigation' : lm}"]`))
      add('landmark-missing', null, lm);

  let last = 0;
  for (const h of document.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
    if (!visible(h)) continue;
    const lvl = +h.tagName[1];
    if (last && lvl > last + 1) add('heading-skip', h, `h${last} -> h${lvl}`);
    last = lvl;
  }
  if (document.querySelectorAll('h1').length !== 1) add('h1-count', null, document.querySelectorAll('h1').length);

  for (const img of document.querySelectorAll('img')) if (!img.hasAttribute('alt')) add('img-alt', img, img.src.split('/').pop());

  for (const f of document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]), select, textarea'))
    if (!(f.id && document.querySelector(`label[for="${CSS.escape(f.id)}"]`)) && !f.closest('label') &&
        !f.getAttribute('aria-label') && !f.getAttribute('aria-labelledby')) add('form-label', f);

  for (const el of document.querySelectorAll('a[href], button, [role=button]')) {
    if (!visible(el)) continue;
    if (!name(el)) add('unnamed-interactive', el);
    const r = el.getBoundingClientRect();
    // Both sides < 24: icon-style targets. Text links fall under WCAG 2.5.8's inline/spacing exceptions.
    if (r.width < 24 && r.height < 24) add('target-size<24', el, `${Math.round(r.width)}x${Math.round(r.height)}`);
  }

  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el) || el.closest('a,button,input,select,textarea,summary,label,[role=button],[tabindex]:not([tabindex="-1"])')) continue;
    if (getComputedStyle(el).cursor === 'pointer' && el.tabIndex < 0 && !['A', 'BUTTON'].includes(el.tagName))
      add('mouse-only', el, 'cursor:pointer, not focusable');
  }

  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const bgOf = (el) => { for (let n = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.backgroundImage !== 'none') return null; // image bg: needs a screenshot
      const c = rgb(s.backgroundColor);
      if (c.length === 4 && c[3] > 0 && c[3] < 1) return null; // translucent bg: needs a screenshot
      if (c.length === 3 || c[3] > 0) return c.slice(0, 3); }
    return [255, 255, 255]; };
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el) || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const s = getComputedStyle(el), bg = bgOf(el); if (!bg) continue;
    if ((rgb(s.color)[3] ?? 1) < 1 || +s.opacity < 1) { add('contrast-check-visually', el, 'translucent text'); continue; }
    const a = lum(rgb(s.color).slice(0, 3)), b = lum(bg);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700);
    if (ratio < (large ? 3 : 4.5)) add('contrast', el, `${ratio.toFixed(2)}:1 ${s.color} on rgb(${bg})`);
  }

  const counts = issues.reduce((c, i) => ((c[i.rule] = (c[i.rule] || 0) + 1), c), {});
  return { url: location.href, counts, issues };
})();
