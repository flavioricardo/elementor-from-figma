// Draws the demo's wheels as SVG, with the real lacing pattern of each build.
// Usage: node make-wheels.mjs
import { writeFileSync } from 'node:fs';

/** On each flange, spokes alternate direction and land `crosses` holes away. */
export function wheel(spokes, crosses, size) {
  const c = size / 2, r = (share) => +(c * share).toFixed(2);
  const at = (radius, angle) => `${(c + radius * Math.cos(angle)).toFixed(2)} ${(c + radius * Math.sin(angle)).toFixed(2)}`;
  const perFlange = spokes / 2, step = (2 * Math.PI) / perFlange;
  let lines = '', nipples = '';
  for (let flange = 0; flange < 2; flange += 1) {
    for (let hole = 0; hole < perFlange; hole += 1) {
      const start = hole * step + (flange * step) / 2 - Math.PI / 2;
      const end = start + (hole % 2 ? -1 : 1) * crosses * step;
      lines += `M${at(r(0.1), start)}L${at(r(0.85), end)}`;
      nipples += `M${at(r(0.81), end)}L${at(r(0.85), end)}`;
    }
  }
  const ring = (radius, width, color) => `<circle cx="${c}" cy="${c}" r="${r(radius)}" stroke="${color}" stroke-width="${r(width)}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" fill="none">`
    + `<path d="${lines}" stroke="#2B1638" stroke-width="${r(0.0065)}"/><path d="${nipples}" stroke="#E4472B" stroke-width="${r(0.017)}"/>`
    + ring(0.965, 0.07, '#2B1638') + ring(0.92, 0.02, '#D19A5B') + ring(0.88, 0.06, '#FFFFFF') + ring(0.85, 0.008, '#2B1638')
    + `<circle cx="${c}" cy="${c}" r="${r(0.12)}" fill="#2B1638"/><circle cx="${c}" cy="${c}" r="${r(0.045)}" fill="#8ED4C5"/></svg>`;
}

for (const [name, spokes, crosses] of [['radial', 20, 0], ['two-cross', 28, 2], ['three-cross', 32, 3]]) {
  writeFileSync(new URL(`../images/wheel-${name}.svg`, import.meta.url), `${wheel(spokes, crosses, 480)}\n`);
}
