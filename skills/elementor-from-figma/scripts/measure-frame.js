// Measures rendered elements against the values of their Figma nodes.
// Runs in the page: `measure.mjs` loads it, or paste it in DevTools and call
// await measureFrame(spec). Resolves to { frame, width, rows, summary }.
//
// spec: { frame, width, tolerance?: 2, elements: [{
//   name, selector, node?,
//   box?:  { x, y, w, h },            px, from the top left of the page
//   type?: { family, size, weight, lineHeight, letterSpacing, webfont?: true },
//   color?, background?,              any CSS color
//   stroke?, fill?,                   icon colors, or "none"; select the <svg>
//   accept?: { "box.h": { reason, value } }   known deviations, kept in the report;
//                                     value: what the page had when it was accepted
// }] }
// Only the given properties are checked, and any other key is refused. Boxes use the
// tolerance; type and color must be equal. An accepted deviation is off again when the
// page no longer has its value; a reason alone accepts any value, with a note. A selector must match exactly one visible element.
window.measureFrame = async function measureFrame(spec) {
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

  /** Every @font-face rule of the page that scripts may read. */
  const fontFaces = [...document.styleSheets].flatMap(function read(sheet) {
    let rules = [];
    try { rules = [...sheet.cssRules]; } catch { /* a stylesheet from another site */ }
    return rules.flatMap((rule) => {
      if (rule instanceof CSSFontFaceRule) return [{ style: rule.style, base: sheet.href ?? document.baseURI }];
      if (rule.styleSheet) return read(rule.styleSheet);
      return rule.cssRules ? read({ cssRules: rule.cssRules, href: sheet.href }) : [];
    });
  });

  /** Whether one of the files of an @font-face rule loads, whatever is installed here. */
  const loadsFile = async ({ style, base }) => {
    const files = [...style.getPropertyValue('src').matchAll(/url\("([^"]+)"\)/g)].map((match) => new URL(match[1], base).href);
    const loads = await Promise.all(files.map((file) => Promise.race([
      new FontFace('measure-frame check', `url("${file}")`).load().then(() => true, () => false),
      new Promise((resolve) => { setTimeout(resolve, 10_000, false); }),
    ])));
    return loads.includes(true);
  };

  /** "loaded" only if visitors get the font too: local() uses a copy installed on this computer. */
  async function webfont(style) {
    const matches = (name, weight) => sameFamily(name, style.fontFamily) && coversWeight(weight, Number(style.fontWeight));
    // The weight counts too: with only 400 loaded, the browser fakes a 600.
    if (![...document.fonts].some((font) => font.status === 'loaded' && matches(font.family, font.weight))) return 'not loaded';
    const faces = fontFaces.filter((face) => matches(face.style.getPropertyValue('font-family'), face.style.getPropertyValue('font-weight') || '400'));
    if (!faces.some((face) => /\blocal\(/.test(face.style.getPropertyValue('src')))) return 'loaded';
    return (await Promise.all(faces.map((face) => face.loads ??= loadsFile(face)))).includes(true) ? 'loaded' : 'only installed here';
  }

  const context = Object.assign(document.createElement('canvas'), { width: 1, height: 1 })
    .getContext('2d', { willReadFrequently: true });
  /** Any CSS color as "r,g,b,a", so #101828 equals rgb(16, 24, 40). */
  const pixel = (color) => {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    return context.getImageData(0, 0, 1, 1).data.join();
  };

  /** Whether the canvas can read it. It ignores var() and inherit, and keeps the color it had. */
  const isColor = (value) => {
    if (!CSS.supports('color', value) || /^currentcolor$/i.test(value.trim())) return false;
    return ['#000000', '#ffffff'].map((before) => {
      context.fillStyle = before;
      context.fillStyle = value;
      return context.fillStyle;
    }).every((after, _, all) => after === all[0]);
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
      if (element[key] !== 'none' && !isColor(element[key])) fail(`invalid color ${element[key]}`);
      wanted.push([key, element[key]]);
    }
    if (!wanted.length) fail('nothing to measure');
    for (const [prop, accept] of Object.entries(element.accept ?? {})) {
      const expected = wanted.find(([name]) => name === prop)?.[1];
      if (expected === undefined) fail(`accept ${prop} is not measured`);
      const { reason, value } = typeof accept === 'string' ? { reason: accept } : accept ?? {};
      if (typeof reason !== 'string' || !reason.trim()) fail(`accept ${prop} needs a reason`);
      if (typeof accept === 'string') continue;
      refuseUnknown(accept, ['reason', 'value'], `${element.name}: accept ${prop}`);
      if (value == null) fail(`accept ${prop} needs the value the page has`);
      if (typeof expected === 'number' && typeof value !== 'number' && value !== 'normal') fail(`accept ${prop}: value must be a number`);
      if (typeof expected === 'string' && typeof value !== 'string') fail(`accept ${prop}: value must be text`);
      // Shapes of an icon that differ are measured as "one color and another".
      if (COLORS.includes(prop) && !value.split(' and ').every((color) => color === 'none' || isColor(color))) fail(`accept ${prop}: invalid color ${value}`);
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
    return {
      'box.x': round(rect.left + scrollX), 'box.y': round(rect.top + scrollY), 'box.w': round(rect.width), 'box.h': round(rect.height),
      'type.family': family(style.fontFamily),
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
  const rows = (await Promise.all(spec.elements.map(async (element) => {
    const wanted = expectations(element);
    // Elementor keeps per-breakpoint copies in the DOM with display:none.
    const visible = [...document.querySelectorAll(element.selector)].filter((match) => match.getClientRects().length);
    if (visible.length !== 1) {
      return [{ name: element.name, prop: 'selector', expected: element.selector, actual: `${visible.length} visible`,
        delta: null, status: visible.length ? 'ambiguous' : 'missing' }];
    }
    const actual = actualValues(visible[0]);
    if (wanted.some(([prop]) => prop === 'type.webfont')) actual['type.webfont'] = await webfont(getComputedStyle(visible[0]));
    return wanted.map(([prop, expected]) => {
      const { ok, delta } = compare(prop, expected, actual[prop]);
      const row = { name: element.name, prop, expected, actual: actual[prop], delta, status: ok ? 'ok' : 'off' };
      const accept = element.accept?.[prop];
      if (!accept) return row;
      if (ok) return { ...row, note: 'accept can be removed' };
      if (typeof accept === 'string') {
        return { ...row, status: 'accepted', reason: accept, note: `any value is accepted: add "value": ${JSON.stringify(actual[prop])}` };
      }
      const { reason, value } = accept;
      if (compare(prop, value, actual[prop]).ok) return { ...row, status: 'accepted', reason };
      return { ...row, reason, note: `accepted at ${value}, changed since` };
    });
  }))).flat();
  for (const { status } of rows) summary[status] += 1;
  return { frame: spec.frame, width, rows, summary };
};
