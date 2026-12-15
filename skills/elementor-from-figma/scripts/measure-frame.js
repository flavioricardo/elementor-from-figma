// Measures rendered elements against the values of their Figma nodes.
// Runs in the page: `measure.mjs` loads it, or paste it in DevTools and call
// measureFrame(spec). Returns { frame, width, rows, summary }.
//
// spec: { frame, width, tolerance?: 2, elements: [{
//   name, selector, node?,
//   box?:  { x, y, w, h },            px, from the top left of the page
//   type?: { family, size, weight, lineHeight, letterSpacing, webfont?: true },
//   color?, background?,              any CSS color
//   stroke?, fill?,                   icon colors, or "none"; select the <svg>
//   accept?: { "box.h": "reason" }    known deviations, kept in the report
// }] }
// Only the given properties are checked, and any other key is refused. Boxes use the tolerance; type and color
// must be equal. A selector must match exactly one visible element.
window.measureFrame = function measureFrame(spec) {
  const KNOWN = { box: ['x', 'y', 'w', 'h'], type: ['family', 'size', 'weight', 'lineHeight', 'letterSpacing', 'webfont'] };
  const COLORS = ['color', 'background', 'stroke', 'fill'];
  const SPEC = ['frame', 'width', 'tolerance', 'elements'];
  const ELEMENT = ['name', 'selector', 'node', 'box', 'type', ...COLORS, 'accept'];
  /** A typo, or a value this tool cannot check, must not pass as "nothing off". */
  const refuseUnknown = (object, known, where) => {
    for (const key of Object.keys(object)) if (!known.includes(key)) throw new Error(`${where}: unknown property ${key}`);
  };
  const ROUNDING = 0.05; // browsers and Figma round fractional type values differently
  const width = document.documentElement.clientWidth;
  if (spec.width !== width) throw new Error(`spec is for ${spec.width}, page is ${width}`);
  if (!spec.elements?.length) throw new Error('spec has no elements');
  refuseUnknown(spec, SPEC, 'spec');

  const round = (value) => Math.round(value * 100) / 100;
  const family = (value) => value.split(',')[0].trim().replace(/^["']|["']$/g, '');
  const sameFamily = (a, b) => family(a).toLowerCase() === family(b).toLowerCase();

  /** `declared` is a FontFace weight: "600", "bold" or a range like "100 900". */
  const coversWeight = (declared, weight) => {
    const [min, max = min] = declared.split(' ').map((value) => ({ normal: 400, bold: 700 })[value] ?? Number(value));
    return weight >= min && weight <= max;
  };

  const context = Object.assign(document.createElement('canvas'), { width: 1, height: 1 })
    .getContext('2d', { willReadFrequently: true });
  /** Any CSS color as "r,g,b,a", so #101828 equals rgb(16, 24, 40). */
  const pixel = (color) => {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    return context.getImageData(0, 0, 1, 1).data.join();
  };

  /** Lists [prop, expected] pairs and rejects specs that would silently check nothing. */
  function expectations(element) {
    const fail = (message) => { throw new Error(`${element.name}: ${message}`); };
    refuseUnknown(element, ELEMENT, element.name);
    const wanted = [];
    for (const group of ['box', 'type']) {
      for (const [key, value] of Object.entries(element[group] ?? {})) {
        if (!KNOWN[group].includes(key)) fail(`unknown property ${group}.${key}`);
        if (key !== 'webfont' && value != null) wanted.push([`${group}.${key}`, value]);
      }
    }
    if (element.type?.family && element.type.webfont !== false) wanted.push(['type.webfont', 'loaded']);
    for (const key of COLORS) {
      if (element[key] == null) continue;
      if (element[key] !== 'none' && !CSS.supports('color', element[key])) fail(`invalid color ${element[key]}`);
      wanted.push([key, element[key]]);
    }
    if (!wanted.length) fail('nothing to measure');
    for (const [prop, reason] of Object.entries(element.accept ?? {})) {
      if (!wanted.some(([name]) => name === prop)) fail(`accept ${prop} is not measured`);
      if (!reason?.trim()) fail(`accept ${prop} needs a reason`);
    }
    return wanted;
  }

  /** An icon takes its color from its shapes. Shapes that differ are all listed. */
  const shapeColors = (element, key) => {
    const shapes = [...element.querySelectorAll('path, circle, ellipse, rect, line, polyline, polygon')]
      .filter((shape) => !shape.closest('defs, clipPath, mask')); // Figma exports a white clip rect
    const colors = new Set((shapes.length ? shapes : [element]).map((shape) => getComputedStyle(shape)[key]));
    if (colors.size > 1) colors.delete('none');
    return [...colors].join(' and ');
  };

  function actualValues(element) {
    const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
    const px = (value) => (value === 'normal' ? value : round(parseFloat(value)));
    // The weight counts too: with only 400 loaded, the browser fakes a 600.
    const loaded = [...document.fonts].some((font) => font.status === 'loaded' &&
      sameFamily(font.family, style.fontFamily) && coversWeight(font.weight, Number(style.fontWeight)));
    return {
      'box.x': round(rect.left + scrollX), 'box.y': round(rect.top + scrollY), 'box.w': round(rect.width), 'box.h': round(rect.height),
      'type.family': family(style.fontFamily), 'type.webfont': loaded ? 'loaded' : 'not loaded',
      'type.size': px(style.fontSize), 'type.weight': Number(style.fontWeight), 'type.lineHeight': px(style.lineHeight),
      'type.letterSpacing': style.letterSpacing === 'normal' ? 0 : px(style.letterSpacing),
      color: style.color, background: style.backgroundColor,
      stroke: shapeColors(element, 'stroke'), fill: shapeColors(element, 'fill'),
    };
  }

  function compare(prop, expected, actual) {
    if (COLORS.includes(prop)) {
      const comparable = [expected, actual].every((color) => CSS.supports('color', color));
      return { ok: comparable ? pixel(expected) === pixel(actual) : expected === actual, delta: null };
    }
    if (prop === 'type.family') return { ok: sameFamily(expected, actual), delta: null };
    if (typeof expected !== 'number' || typeof actual !== 'number') return { ok: expected === actual, delta: null };
    const delta = round(actual - expected);
    return { ok: Math.abs(delta) <= (prop.startsWith('box.') ? spec.tolerance ?? 2 : ROUNDING), delta };
  }

  const summary = { ok: 0, off: 0, accepted: 0, missing: 0, ambiguous: 0 };
  const rows = spec.elements.flatMap((element) => {
    const wanted = expectations(element);
    // Elementor keeps per-breakpoint copies in the DOM with display:none.
    const visible = [...document.querySelectorAll(element.selector)].filter((match) => match.getClientRects().length);
    if (visible.length !== 1) {
      return [{ name: element.name, prop: 'selector', expected: element.selector, actual: `${visible.length} visible`,
        delta: null, status: visible.length ? 'ambiguous' : 'missing' }];
    }
    const actual = actualValues(visible[0]);
    return wanted.map(([prop, expected]) => {
      const { ok, delta } = compare(prop, expected, actual[prop]);
      const reason = ok ? undefined : element.accept?.[prop];
      return { name: element.name, prop, expected, actual: actual[prop], delta,
        status: ok ? 'ok' : reason ? 'accepted' : 'off', ...(reason && { reason }) };
    });
  });
  for (const { status } of rows) summary[status] += 1;
  return { frame: spec.frame, width, rows, summary };
};
