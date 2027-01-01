// Makes the visible texts of the open page longer and lists what breaks because of it.
// Runs in the page: `stretch.mjs` loads it, or paste it in DevTools and call
// await stretchText(). Nothing is saved; reload to get the page back.
//
// options: { grow?: 1.3 (30% longer), skip?: a CSS selector of texts to leave alone }
// Resolves to { width, grow, stretched, kept, rewritten, problems, warnings }.
//   problems   { problem, text, element, detail }, at most one per text. `problem` is
//              off screen, cut, over text, over image or out of box
//   warnings   texts shortened on purpose, by an ellipsis or a line limit
//   kept       logo and skipped texts; rewritten: texts the page put back, not tested
// Only what was fine before is listed. It does not judge looks: see the capture.
window.stretchText = async function stretchText({ grow = 1.3, skip = '' } = {}) {
  if (!(grow > 1)) throw new Error(`grow must be more than 1, got ${grow}`);
  if (skip) document.querySelector(skip); // an invalid selector throws here
  const SIDE = 2; // px a text may pass a box sideways
  const LINE = 0.35; // share of a line that may pass or cover: letters are smaller than their line
  const pageWidth = document.documentElement.clientWidth;

  const ancestors = (element) => {
    const list = [];
    for (let at = element; at && at !== document.body && at !== document.documentElement; at = at.parentElement) list.push(at);
    return list;
  };
  const hint = (element) => element.tagName.toLowerCase()
    + (element.id ? `#${element.id}` : [...element.classList].slice(0, 2).map((name) => `.${name}`).join(''));
  const overlap = (a, b) => ({ w: Math.min(a.right, b.right) - Math.max(a.left, b.left), h: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) });

  // "logo" as a word, so not "catalogo". The body is never looked at: WordPress gives it wp-custom-logo.
  const LOGO = /(?:^|[-_\s])logo(?![a-z])|Logo(?![a-z])/;
  const isHomeLink = (element) => {
    if (element.tagName !== 'A' || !element.getAttribute('href') || element.getAttribute('href') === '#') return false;
    const { origin, pathname, search, hash } = new URL(element.href);
    return origin === location.origin && pathname === '/' && !search && ['', '#/', '#top'].includes(hash);
  };
  const isLogo = (element) => ancestors(element)
    .some((at) => LOGO.test(`${at.id} ${at.getAttribute('class') ?? ''}`) || isHomeLink(at));

  /** The boxes around a text that can hold or clip it, from the inside out. */
  function boxes(element) {
    const list = [];
    let escapes = false; // an absolute element ignores the boxes up to its containing block
    for (const at of ancestors(element)) {
      const style = getComputedStyle(at);
      if (style.display === 'inline' || style.display === 'contents') continue;
      const contains = style.position !== 'static' || style.transform !== 'none';
      if (!escapes || contains) {
        escapes = false;
        list.push({ at, style, rect: at.getBoundingClientRect() });
      }
      if (style.position === 'fixed') break;
      if (style.position === 'absolute') escapes = true;
    }
    return list;
  }

  /** The lines of a text, as high as its line height at most. */
  function linesOf(node) {
    const range = document.createRange();
    range.selectNodeContents(node);
    const lineHeight = parseFloat(getComputedStyle(node.parentElement).lineHeight) || Infinity;
    return [...range.getClientRects()].filter(({ width, height }) => width > 1 && height > 1)
      .map(({ left, right, top, bottom, height }) => {
        const trim = Math.max(0, (height - lineHeight) / 2);
        return { left, right, top: top + trim, bottom: bottom - trim };
      });
  }

  /** What is wrong with one text now, and the parts of its lines that can be seen. */
  function look(node) {
    const lines = linesOf(node), found = new Map();
    if (!lines.length) return { found, seen: [] };
    const text = { left: Math.min(...lines.map((line) => line.left)), right: Math.max(...lines.map((line) => line.right)),
      top: Math.min(...lines.map((line) => line.top)), bottom: Math.max(...lines.map((line) => line.bottom)) };
    const down = parseFloat(getComputedStyle(node.parentElement).fontSize) * LINE;
    const visible = { left: 0, right: pageWidth, top: -Infinity, bottom: Infinity };
    for (const { at, style, rect } of boxes(node.parentElement)) {
      const x = Math.max(text.right - rect.right, rect.left - text.left), y = Math.max(text.bottom - rect.bottom, rect.top - text.top);
      const by = `${Math.round(Math.max(x, y))}px`;
      const clipsX = style.overflowX !== 'visible', clipsY = style.overflowY !== 'visible';
      const scrolls = (value) => value === 'auto' || value === 'scroll';
      if ((clipsX && x > SIDE && !scrolls(style.overflowX)) || (clipsY && y > down && !scrolls(style.overflowY))) {
        const onPurpose = style.textOverflow === 'ellipsis' || style.webkitLineClamp !== 'none';
        if (!found.has('cut') && !found.has('shortened')) found.set(onPurpose ? 'shortened' : 'cut', `${by} hidden by ${hint(at)}`);
      }
      const painted = !/^rgba\(.*, 0\)$|^transparent$/.test(style.backgroundColor) || style.backgroundImage !== 'none'
        || (parseFloat(style.borderTopWidth) > 0 && parseFloat(style.borderLeftWidth) > 0);
      if (painted && !clipsX && !clipsY && (x > SIDE || y > down) && !found.has('out of box')) found.set('out of box', `${by} out of ${hint(at)}`);
      // What a box scrolls or hides is not on the page outside of it.
      if (clipsX) { visible.left = Math.max(visible.left, rect.left); visible.right = Math.min(visible.right, rect.right); }
      if (clipsY) { visible.top = Math.max(visible.top, rect.top); visible.bottom = Math.min(visible.bottom, rect.bottom); }
      if (scrolls(style.overflowX)) { text.left = Math.max(text.left, rect.left); text.right = Math.min(text.right, rect.right); }
      if (scrolls(style.overflowY)) { text.top = Math.max(text.top, rect.top); text.bottom = Math.min(text.bottom, rect.bottom); }
    }
    // Behind a narrower box that clips, the side of the page is not what hides the text.
    const past = Math.max(visible.right >= pageWidth - SIDE ? text.right - pageWidth : 0, visible.left <= SIDE ? -text.left : 0);
    if (past > SIDE) found.set('off screen', `${Math.round(past)}px past the side of the page`);
    const seen = lines.map((line) => ({ left: Math.max(line.left, visible.left), right: Math.min(line.right, visible.right),
      top: Math.max(line.top, visible.top), bottom: Math.min(line.bottom, visible.bottom) }))
      .filter((line) => line.right - line.left > 1 && line.bottom - line.top > 1);
    return { found, seen };
  }

  const covers = (lines, others) => lines.some((line) => others.some((other) => {
    const { w, h } = overlap(line, other);
    return w > SIDE && h > Math.min(line.bottom - line.top, other.bottom - other.top) * LINE;
  }));

  // A turned text has a rectangle bigger than itself, and a pinned one covers the page by design.
  const isTurned = (style) => {
    const { b, c } = new DOMMatrix(style.transform === 'none' ? '' : style.transform);
    return Math.abs(b) > 0.001 || Math.abs(c) > 0.001 || !['none', '0deg'].includes(style.rotate);
  };
  const floats = (element) => ancestors(element).some((at) => {
    const style = getComputedStyle(at);
    return ['fixed', 'sticky'].includes(style.position) || isTurned(style);
  });

  const isVisible = (element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const images = [...document.querySelectorAll('img, video, svg')]
    .filter((image) => isVisible(image) && image.getBoundingClientRect().width > 40 && !floats(image));

  scrollTo({ top: 0, left: 0, behavior: 'instant' });
  const texts = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode, element = node.parentElement;
    if (!node.data.trim() || element.closest('script, style, noscript, template, svg, select, textarea') || !isVisible(element)) continue;
    const before = look(node);
    if (before.seen.length) texts.push({ node, element, before, original: node.data, overlaps: !floats(element) });
  }

  /** For each text, the texts and images it covers now. */
  const coverings = (seenOf) => texts.map((text, index) => {
    if (!text.overlaps) return new Set();
    const over = new Set();
    texts.forEach((other, at) => {
      if (at !== index && other.overlaps && covers(seenOf(text), seenOf(other))) over.add(other);
    });
    for (const image of images) if (covers(seenOf(text), [image.getBoundingClientRect()])) over.add(image);
    return over;
  });
  const coveredBefore = coverings((text) => text.before.seen);

  let kept = 0;
  for (const text of texts) {
    const { node, element, original } = text;
    const words = original.trim();
    if (!/\p{L}{2}/u.test(words)) continue; // prices, numbers, symbols
    if (isLogo(element) || (skip && element.closest(skip))) { kept += 1; continue; }
    const length = words.replace(/\s+/g, ' ').length;
    const extra = ` ${words.replace(/\s+/g, ' ')}`.repeat(Math.ceil(grow)).slice(0, Math.max(2, Math.round(length * (grow - 1)))).trimEnd();
    text.grown = original.trimEnd() + extra + /\s*$/.exec(original)[0];
    node.data = text.grown;
  }
  const frame = () => new Promise((resolve) => { requestAnimationFrame(resolve); });
  await frame();
  await frame();
  await Promise.race([
    Promise.all(document.getAnimations().filter(({ effect }) => Number.isFinite(effect?.getComputedTiming().endTime))
      .map((animation) => animation.finished.catch(() => {}))),
    new Promise((resolve) => { setTimeout(resolve, 2000); }),
  ]);

  const grown = texts.filter((text) => text.grown);
  const rewritten = grown.filter(({ node, grown: data }) => !node.isConnected || node.data !== data);
  for (const text of texts) text.after = text.node.isConnected ? look(text.node) : { found: new Map(), seen: [] };
  const coveredAfter = coverings((text) => text.after.seen);

  const problems = [], warnings = [], paired = new Set();
  texts.forEach((text, index) => {
    const { before, after, element, original } = text;
    const add = (list, problem, detail) => list.push({ problem, text: original.trim().replace(/\s+/g, ' ').slice(0, 60), element: hint(element), detail });
    const lost = ['off screen', 'cut', 'shortened'];
    if (!lost.some((problem) => before.found.has(problem))) {
      const problem = lost.find((candidate) => after.found.has(candidate));
      if (problem) return add(problem === 'shortened' ? warnings : problems, problem, after.found.get(problem));
    }
    const over = [...coveredAfter[index]].filter((other) => !coveredBefore[index].has(other));
    // Blame the text that grew, and report a pair of texts once.
    const other = over.find((candidate) => candidate.node && !paired.has(candidate) && (text.grown || !candidate.grown));
    if (other) {
      paired.add(text);
      return add(problems, 'over text', `covers "${other.original.trim().replace(/\s+/g, ' ').slice(0, 40)}" (${hint(other.element)})`);
    }
    const image = over.find((candidate) => !candidate.node);
    if (image) return add(problems, 'over image', `covers ${hint(image)}`);
    if (after.found.has('out of box') && !before.found.has('out of box')) add(problems, 'out of box', after.found.get('out of box'));
  });
  return { width: pageWidth, grow, stretched: grown.length - rewritten.length, kept, rewritten: rewritten.length, problems, warnings };
};
