// Turns the saved Figma reading (demo/figma/nodes.json) into measurement specs.
// Usage: node make-specs.mjs
// Each row: Figma layer path, CSS selector on the page, and the box values to
// check. Texts that hug their content in the browser skip the width.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ALL = ['x', 'y', 'w', 'h'], NO_WIDTH = ['x', 'y', 'h'];
const CARDS = ['Card Radial', 'Card Two-cross', 'Card Three-cross'];

const LAYERS = [
  ['Header', '.fd-header', ALL],
  ['Header / Logo / Mark', '.fd-header .fd-logo-mark', ALL],
  ['Header / Logo / Name', '.fd-header .fd-logo-name', ALL],
  ['Header / Navigation / Builds', '.fd-nav a:nth-of-type(1)', ALL],
  ['Header / Navigation / Questions', '.fd-nav a:nth-of-type(2)', ALL],
  ['Header / Navigation / Visit', '.fd-nav a:nth-of-type(3)', ALL],
  ['Header / Menu button', '.fd-menu-button', ALL],
  ['Header / Menu button / Menu', '.fd-menu-button svg', ALL],
  ['Hero', '.fd-hero', ALL],
  ['Hero / Hero text / Title', '.fd-hero-title h1', ALL],
  ['Hero / Hero text / Lead', '.fd-hero-lead p', ALL],
  ['Hero / Hero text / Book a build', '.fd-hero-button a', ALL],
  ['Hero / Hero text / Book a build / Label', '.fd-hero-button .elementor-button-text', ALL],
  ['Hero / Hero text / Book a build / Arrow', '.fd-hero-button svg', ALL],
  ['Hero / Hero wheel', '.fd-hero-wheel img', ALL],
  ['Builds', '.fd-builds', ALL],
  ['Builds / Builds heading / Title', '.fd-builds-title h2', ALL],
  ['Builds / Builds heading / Intro', '.fd-builds-intro p', ALL],
  ...CARDS.flatMap((card, index) => {
    const path = `Builds / Cards / ${card}`, selector = `.fd-card-${index + 1}`;
    return [
      [path, selector, ALL],
      [`${path} / Wheel`, `${selector} img`, ALL],
      [`${path} / Text / Title`, `${selector} h3`, ALL],
      [`${path} / Text / Description`, `${selector} .fd-card-description p`, ALL],
      [`${path} / Text / Spec`, `${selector} .fd-card-spec p`, ALL],
    ];
  }),
  ['Questions', '.fd-questions', ALL],
  ['Questions / Questions heading / Title', '.fd-questions-title h2', ALL],
  ['Questions / Questions heading / Contact', '.fd-questions-contact p', ALL],
  ...[1, 2, 3, 4].flatMap((number) => {
    const path = `Questions / Accordion / Question ${number}`, selector = `.fd-accordion details:nth-of-type(${number})`;
    return [
      [path, selector, ALL],
      [`${path} / Question row / Question`, `${selector} .e-n-accordion-item-title-text`, NO_WIDTH],
      [`${path} / Question row / Toggle`, `${selector} summary svg`, ALL],
    ];
  }),
  ['Questions / Accordion / Question 1 / Answer', '.fd-answer-1 p', ALL],
  ['Closing / Closing panel', '.fd-closing', ALL],
  ['Closing / Closing panel / Closing text / Title', '.fd-closing-title h2', ALL],
  ['Closing / Closing panel / Closing text / Hours', '.fd-closing-hours p', ALL],
  ['Closing / Closing panel / Book a build', '.fd-closing-button a', ALL],
  ['Closing / Closing panel / Book a build / Label', '.fd-closing-button .elementor-button-text', ALL],
  ['Closing / Closing panel / Book a build / Arrow', '.fd-closing-button svg', ALL],
  ['Footer', '.fd-footer', ALL],
  ['Footer / Logo / Mark', '.fd-footer .fd-logo-mark', ALL],
  ['Footer / Logo / Name', '.fd-footer .fd-logo-name', ALL],
  ['Footer / Address', '.fd-footer-address p', ALL],
  ['Footer / Note', '.fd-footer-note p', ALL],
];

export function makeSpec(frame) {
  const nodes = new Map(frame.nodes.map((node) => [node.path, node]));
  const elements = LAYERS.filter(([path]) => nodes.has(path)).map(([path, selector, sides]) => {
    const { id, box, type, color, background, stroke, fill } = nodes.get(path);
    return {
      name: path,
      node: id,
      selector,
      box: Object.fromEntries(sides.map((side) => [side, box[ALL.indexOf(side)]])),
      ...(type && { type }),
      ...(color && { color }),
      ...(background && { background }),
      ...(stroke && { stroke, fill }),
    };
  });
  return { frame: frame.name, width: frame.width, tolerance: 2, elements };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { frames } = JSON.parse(readFileSync(new URL('../figma/nodes.json', import.meta.url), 'utf8'));
  for (const frame of frames) {
    const name = frame.width === 360 ? 'mobile' : 'desktop';
    writeFileSync(new URL(`${name}.json`, import.meta.url), `${JSON.stringify(makeSpec(frame), null, 2)}\n`);
  }
}
