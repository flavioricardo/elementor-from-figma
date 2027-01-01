# Longer text check: design

Approved by Flávio on 2026-12-31.

## Why

`measure.mjs` checks a page with the exact text of the Figma frame. After delivery a
client writes a longer title, and the page can break while every measurement still
passes. Two readers of the launch article asked for this check.

A throwaway draft was run on two real pages first. On our own demo, which passes every
check of the skill, text about 30% longer makes the hero button touch the wheel at
360px, and doubled text puts the paragraph on top of it, unreadable. On a live React
page it found header links pushed off the screen and labels covering their values.

## Goals

- One command that makes the visible texts longer in an open page, reports what broke
  because of it, and saves a capture.
- Works on any page, without a Figma spec. Nothing is saved to the site.
- Few false alarms: only what was fine before and is broken after.

## Non-goals

Closed menus, one very long word, text inside images, and looks (uneven cards, tight
padding). The capture is there for looks. It is not an accessibility zoom test.

## Behavior

`node stretch.mjs <out-dir> <url> [width...] [--grow 1.3] [--skip <selector>]`

- Default widths 1440 and 360, like `shoot.mjs`. `--grow 2` doubles the text.
- Each text grows by repeating its own characters after a space, so "Sign in" grows by
  30%, not by a whole word. Texts without two letters in a row (prices, numbers) stay.
- The logo stays: a short element with `logo` in its id or class and no title or second link, or a link to the home
  page. So does whatever `--skip` matches. Hidden text is not touched.
- Findings, at most one per text, the first that applies:

| Problem | Meaning |
|---|---|
| `cut` | part of the text is hidden by a box that clips |
| `off screen` | the text passes the side of the page |
| `over text` | it covers another text |
| `over image` | it covers an image, a video, a map or a form field |
| `covered` | another part of the page hides it |
| `out of box` | it leaves the box whose background or border holds it |

- Text under a rotated or skewed element is not checked for overlap: its rectangle is
  bigger than the text. Text inside a fixed or sticky element is only compared with the
  rest of that element.
- Text in an endless animation, such as a ticker, is counted and not tested.
- An ellipsis or a line limit is a warning, not a problem. Text in a scrolling box is fine.
- If the page writes its own text back, the count is reported: those were not tested.
- Writes `<slug>-<width>-long.png`. Exits 1 on any problem or if a page fails to open.

## Demo

The hero wheel has a fixed position on mobile. It goes into the flow of the section, at
the same place with the approved text, so longer text pushes it down. The desktop hero
gets vertical padding, so its button never touches the edge. The Figma measurements must
stay at 467 and 444 values with 0 off.

## Approaches

1. **Lengthen everything automatically (chosen).** Runs anywhere; the growth is our rule.
2. Long text written per element in the spec. More realistic, but it is manual work and
   tests only what somebody remembered.
3. Font size at 200%. That is an accessibility test, a different problem.

## Verification

Fixtures for each problem and for each false alarm, then the real pages: the demo in
WordPress before and after its fix, at 1440, 1024, 768 and 360, with `--grow` 1.3 and 2,
and a live page that was not built with this skill. Someone looks at every capture.
