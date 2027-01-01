# Changelog

## 0.4.0 (2027-01-01)

- An accepted deviation keeps the value it was accepted at:
  `"accept": { "box.h": { "reason": "longer copy", "value": 80 } }`. If the page changes
  again, `measure.mjs` reports it as off. Before, an accepted gap could grow unnoticed.
- A reason alone still works, with a note that gives the value to add. An accept that is
  no longer needed gets a note too.
- `var()`, `inherit` and `currentcolor` are refused as spec colors. They could pass without
  being compared: use the color itself.

## 0.3.0 (2026-12-31)

- New `stretch.mjs`: makes the texts of a page longer, without saving, and lists what
  gets cut, goes off screen, covers another text or image, gets covered, or leaves its box.
- The demo hero grows with its text. Before, a longer text went over the wheel on mobile.

## 0.2.3 (2026-12-15)

- `warm.sh` no longer counts a redirect as a warmed page. It shows the address to use
  and exits 1.

## 0.2.2 (2026-12-15)

- A font counts as loaded only if one of its files loads. A copy installed on your
  computer no longer hides a missing file.
- A page that redirects to an error page now fails, and a page that never answers
  fails after 30 seconds.
- `shoot.mjs` and `measure.mjs` report redirects and images that did not load.
- The page scripts refuse a post ID that does not exist.
- `elementor-css-append.php` warns when Elementor Pro is not active.
- `warm.sh` exits 1 if any URL failed.
- The docs show how to load `elementor-lib.php` from a file outside the skill folder.
- If you run `measureFrame(spec)` in DevTools, put `await` before it.

## 0.2.1 (2026-12-15)

Update if you use the WP-CLI scripts: the first three fixes protect page data.

- Two saves in the same second no longer overwrite the first backup.
- A restore checks the file and backs up the current page first.
- On Windows, arguments such as `/wp-content` reach WP-CLI unchanged. Git Bash used
  to turn them into `C:/Program Files/Git/wp-content`.
- Captures wait for backgrounds that Elementor loads during the scroll.
- A spec with a key the tool does not know stops with an error instead of passing.

## 0.2.0 (2026-12-15)

Renamed from `figma-elementor-fidelity` to `elementor-from-figma`. If you installed
0.1.0, remove the old name and install the new one.

## 0.1.0 (2026-12-15)

First public version.
