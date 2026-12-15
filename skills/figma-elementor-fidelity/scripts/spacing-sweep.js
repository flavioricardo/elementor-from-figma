// Page-agnostic spacing sweep: numbers, not eyeballs. Run at each reference
// width and compare against the spacing system derived from Figma
// get_metadata coordinates (frame margins, first-section y, inter-section gaps).
(() => {
  // Every top-level Elementor document in order: header, page/single, footer.
  const roots = [...document.querySelectorAll('[data-elementor-type]')].filter((r) =>
    !r.parentElement.closest('[data-elementor-type]') && !['popup', 'loop-item'].includes(r.dataset.elementorType));
  // A <main> container only wraps the sections, so list what is inside it.
  const sections = (el) => (el.tagName === 'MAIN' ? [...el.children] : [el]);
  const tops = roots.flatMap((r) => [...r.children].flatMap(sections).map((el) => [r.dataset.elementorType, el]))
    .filter(([, el]) => el.getBoundingClientRect().height > 0);
  let prevBottom = null;
  const rows = tops.map(([doc, el]) => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    const inner = el.querySelector(':scope > .e-con-inner');
    const pad = (x) => x && ['Top', 'Right', 'Bottom', 'Left'].map((k) => parseFloat(getComputedStyle(x)[`padding${k}`])).join('/');
    const row = { doc, id: el.dataset.id || el.id, y: Math.round(r.top + scrollY), h: Math.round(r.height),
      gapAbove: prevBottom === null ? null : Math.round(r.top + scrollY - prevBottom),
      x: Math.round(r.left), w: Math.round(r.width), pad: pad(el), innerPad: pad(inner),
      innerW: inner ? Math.round(inner.getBoundingClientRect().width) : null, bg: s.backgroundColor };
    prevBottom = r.bottom + scrollY;
    return row;
  });
  return { width: innerWidth, overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth, sections: rows };
})();
