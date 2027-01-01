# elementor-from-figma

Build a WordPress page in Elementor from a Figma design, measure the result
against the design, and write down every deviation.

It is a skill for [Claude Code](https://claude.com/claude-code): instructions plus
scripts you can also run on their own.

![Figma frame, the page in Elementor, and one over the other, at 1440px](demo/results/compare-desktop.png)

*Left: the Figma frame. Center: the page in Elementor free. Right: one over the
other at 50%.*

<details>
<summary>The same comparison on mobile, at 360px</summary>

![Figma frame, the page in Elementor, and one over the other, at 360px](demo/results/compare-mobile.png)

</details>

## Measured, not eyeballed

The skill reads position, size, type and color of each layer in Figma, then reads
the same values from the rendered page:

| Element | Property | Figma | Page | Delta | Status |
| --- | --- | --- | --- | --- | --- |
| Header / Navigation / Builds | box.x | 1087 | 1088.38 | 1.38 | ok |
| Hero / Hero text / Title | type.size | 120 | 120 | 0 | ok |
| Hero / Hero text / Title | type.lineHeight | 108 | 108 | 0 | ok |
| Hero / Hero text / Title | type.webfont | loaded | loaded |  | ok |
| Hero / Hero text / Title | color | #2B1638 | rgb(43, 22, 56) |  | ok |
| Hero / Hero text / Book a build | box.w | 173 | 172.06 | -0.94 | ok |
| Hero / Hero text / Book a build / Arrow | stroke | #8ED4C5 | rgb(142, 212, 197) |  | ok |

Positions and sizes may differ by up to 2px. Type and color must be equal. What
stays off needs a written reason, and the reason goes into the report. It covers the value
it was written for: if the page changes again, the check fails.

In the demo, 467 values at 1440px and 444 values at 360px are within tolerance, and
none is off. See the [full results, what they do not cover, and the template to
import](demo/README.md).

## Install

In Claude Code:

```sh
claude plugin marketplace add flavioricardo/elementor-from-figma
claude plugin install elementor-from-figma@elementor-from-figma
```

Or with the [skills](https://github.com/vercel-labs/skills) command:

```sh
npx skills add flavioricardo/elementor-from-figma
```

Then ask for what you need: "turn my Figma frame into an Elementor page", "why
doesn't this section match the design?", "the client still sees the old version".

## What it does

- **Extracts** the exact values of each Figma layer into a spec.
- **Builds** in Elementor, section by section. It asks before it changes the site.
  The bundled WP-CLI scripts back up the page before each write.
- **Measures** the page at the width of each frame, and captures it for your review.
- **Tries longer text:** makes the visible texts of the page longer, without saving, and
  lists what gets cut, covered or pushed off screen.
- **Checks before launch:** accessibility, horizontal overflow, caches, old
  addresses left in Elementor data, and search engines still blocked.

It starts on a local or staging site, never on production.

## Elementor traps it knows

Fourteen CSS traps and one cache trap, each with symptom, cause and fix. Some of
them:

- [Padding on a boxed container adds up](skills/elementor-from-figma/references/css-traps.md#boxed-container-padding)
- [The margin is not on the element you target](skills/elementor-from-figma/references/css-traps.md#widget-top-margin)
- [A collapsed child still takes a gap](skills/elementor-from-figma/references/css-traps.md#gap-collapsed-children)
- [A line icon turns into a blob](skills/elementor-from-figma/references/css-traps.md#stroke-icons)
- [Old custom CSS fights yours](skills/elementor-from-figma/references/css-traps.md#legacy-custom-css)
- [The user still sees the old page](skills/elementor-from-figma/references/css-traps.md#stale-cache)

## Requirements

- WordPress with Elementor. The free version is enough.
- WP-CLI and `jq`, to read and write page data. [LocalWP](https://localwp.com)
  already includes WP-CLI.
- Node 22 or later and Chrome, to measure and capture.
- Python 3 with Pillow, only for the image comparisons.
- Figma access through MCP, or the values and PNG exports from you. Figma limits
  MCP reads on some plans: see
  [tooling setup](skills/elementor-from-figma/references/tooling-setup.md).

There is no telemetry, no account and no npm dependency.

## Limits

- The whole flow was tested on Windows with LocalWP. The capture, measuring and
  comparison scripts also run on Linux in CI. The WP-CLI wrapper has macOS and
  Linux paths that have not been tested.
- The demo uses containers and classic widgets. It does not cover Atomic
  elements (V4).
- Two paths in the skill need Elementor Pro and are not part of the demo: page
  `custom_css` and Elementor's official MCP server.
- Measuring covers the frames you have. Hover states, open menus and the widths in
  between still need a look.
- The longer text check repeats words that are already there. It does not open menus,
  tabs or hidden slides, change form fields, test moving strips, try one very long
  word or judge looks, so open its captures.

## Author

I'm Flávio Meira, a front-end and WordPress developer. I take freelance WordPress
work, such as Figma to Elementor builds:
[write to me at fmeira.dev](https://fmeira.dev/#contact).

Found a bug or a trap that is missing?
[Open an issue](https://github.com/flavioricardo/elementor-from-figma/issues).

[MIT license](LICENSE)
