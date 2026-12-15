# Tooling setup & operational playbook

Validated on a real build (WordPress 7 + Elementor 4.1 + LocalWP + Figma MCP, 2026-07);
scripts re-validated on Windows/LocalWP 2026-12. Read during Phase 0 and on any
connection/write/cache issue. Script paths are relative to the skill folder.

## Requirements

| Tool | Used for |
|---|---|
| WP-CLI (bundled with LocalWP) and `jq` | reading and writing Elementor data |
| Node 22+ and Chrome | `measure.mjs`, `shoot.mjs` |
| Python 3 with Pillow | `compare-frame.py`, `pixel-diff.py` |
| Figma read access (MCP, or the values and PNG exports from the user) | the spec to measure against |

**Figma MCP limit:** files on a Starter plan, or a View or Collab seat on any
plan, allow 20 read calls per month (checked 2026-12; confirm the current limit).
Save the first full read in the project and work from that file.

**CSS without Elementor Pro:** page `custom_css` is a Pro feature, so
`elementor-css-append.php` has no effect on a free site. Put the rules in a
`<style>` tag inside an HTML widget; it also travels with the page export.

**Importing a template that uses SVG files:** turn on Elementor > Settings >
Advanced > Enable Unfiltered File Uploads first. With it off, Elementor (checked
on 4.4.3) reports a successful import but replaces SVG images with a gray
placeholder and drops SVG icons.

## MCP options (check in this order, search for current state first)

1. **Elementor MCP (official, 2026-09+)** — Elementor + Pro ≥ 4.3, WordPress ≥ 6.8.
   wp-admin → Elementor → Elementor MCP → Enable MCP access → pick the client
   (Claude Code / Claude Desktop / Other) → Generate Prompt. That creates an
   application password for the logged-in user and a setup prompt to paste in
   the client. Works on Atomic (V4) elements, global classes/variables,
   dynamic data and templates. Revoke per client in Users → Profile →
   Application Passwords; site-wide kill switch on the same Elementor page.
   Angie (Elementor's own agent plugin) adds more tools when installed.
2. **WordPress MCP Adapter** (plugin, built on the core Abilities API since
   WP 6.9) — exposes only abilities that some plugin registered and marked
   public; often read-only for page building.
3. **WP-CLI fallback** — below.

## Write path (the one that actually works)

WordPress/Elementor MCP adapters frequently expose read-only or broken write
paths. Validate in Phase 0; when writes fail, the canonical fallback is
**WP-CLI `eval-file`** editing two post metas directly:

- `_elementor_data` — the page's element tree (JSON string)
- `_elementor_page_settings` — array; `custom_css` lives here

Write protocol (every mutation) — implemented in `scripts/elementor-lib.php`:
1. **Backup first** (`efw_backup`, automatic inside `efw_save_data` /
   `efw_save_settings`). Undo: `wp eval-file scripts/elementor-backup.php restore <file>`.
2. Decode → mutate → `update_post_meta($id, '_elementor_data', wp_slash(wp_json_encode($data)))`,
   then read back. `wp_slash` is required: without it backslashes are stripped
   and the JSON corrupts. `efw_save_data` does all of it.
3. CSS goes through `scripts/elementor-css-append.php <id> <marker> <file>`:
   it prints the legacy markers and `@media` count first, matches the marker
   **exactly** (a prefix match — `contact` vs `contact-btn` — would skip
   silently), and appends LAST. When legacy rules conflict, add `!important`
   in your block instead of editing history.
4. `scripts/elementor-flush.php` + `scripts/warm.sh`. No exceptions, even for "tiny" changes.

Orientation before editing: `scripts/elementor-tree.php <id>` (ids, types,
linked globals, classes) instead of dumping the raw JSON into context.

## LocalWP: WP-CLI wrapper

`scripts/localwp-wp.sh <site-name|id|domain> <wp args>` — resolves the site in
Local's `sites.json`, then runs Local's bundled PHP (with the site's own
php.ini) and bundled `wp-cli.phar`:

| OS | Local data | DB connection |
|---|---|---|
| Windows | `%APPDATA%\Local` | TCP, per-site port (`sites.json` → `services.mysql.ports.MYSQL`); `DB_HOST` is `localhost` |
| macOS | `~/Library/Application Support/Local` | socket `run/<id>/mysql/mysqld.sock` |
| Linux | `~/.config/Local` | socket, plus `LD_LIBRARY_PATH` for bundled libs |

"Error establishing a database connection" = site stopped in Local. Start it
there; there is no CLI for that.

## The cache flush cycle (run after EVERY write)

Elementor caches compiled CSS per page in meta AND files; page-cache plugins
(often two at once — e.g. Breeze + WP-Optimize) cache full HTML. Miss one layer
and the user reports "still broken" hours later while your DOM is fine.

```
wp eval-file scripts/elementor-flush.php     # steps 1–3, prints what it purged
scripts/warm.sh <clean-url>...               # step 4
```
1. `_elementor_css` and `_elementor_element_cache` for ALL posts (shared
   templates/globals change other pages too) + Elementor CSS files
2. object cache
3. every page-cache plugin present — check the "purged:" list names each one
   the site has; a missing name means a cache layer the script doesn't know
4. WARM with CLEAN URLs, 2 hits each

Warming with a query string fills nothing, and a user who still sees the old page
means a missed layer: see [the stale cache trap](css-traps.md#stale-cache).

## Visual verification kit

- **Renderer of record: headless Chrome.** Browser panes/emulators can be stuck
  at a wrong width or zoom, and so can `chrome --window-size=360`: Chrome has a
  minimum window width (500px on Windows), so the "mobile" image is a cropped
  500px layout. `node scripts/shoot.mjs <dir> <url>` sets the width through the
  DevTools Protocol, captures the full page at 1440 and 360, and fails if the
  page is laid out at any other width.
- **Two different proofs.** Against Figma, use numbers: `scripts/measure.mjs`
  checks each element with its node values (2px on boxes; type and color equal).
  Figma and browsers draw text differently, so an image diff against the frame
  never reaches zero; `scripts/compare-frame.py` only helps a person look. Between
  two captures of the same page, zero is possible: use `scripts/pixel-diff.py`.
- **Numbers from the DOM, pixels from screenshots.** Measure boxes with
  `getBoundingClientRect`/`getComputedStyle` in a driven browser — EXCEPT:
  - `getComputedStyle(container).backgroundImage` may report `none` while the
    background renders. For backgrounds, evidence = screenshot.
  - CSS **transitions freeze** in paint-suspended emulation and **beat
    `!important`** while running: a rule can "not apply" during measurement.
    Inject `transition:none !important`, re-measure, and prefer driving state
    by class over relying on the widget's transition.
  - `requestAnimationFrame` does not fire in a backgrounded pane. To trigger a
    CSS transition from JS deterministically, force a reflow instead:
    `el.classList.remove('open'); void el.offsetWidth; el.classList.add('open')`.
  - A "broken/cut" mobile viewport may be a stuck pinch-zoom in device
    emulation: check `visualViewport.scale !== 1` before touching CSS.
  - To measure text width, use a rendered element (`getBoundingClientRect`),
    NOT `canvas.measureText` — it ignores `letter-spacing`.
- **Prove "zero visual impact" with a pixel-diff**, not by eyeballing: capture
  before/after screenshots (`shoot.mjs`) and run
  `scripts/pixel-diff.py before.png after.png diff.png` — "identical" (exit 0)
  = 0 changed pixels; otherwise it prints the changed bbox and marks it red.
  This is the acceptance test for a11y/refactor batches that must not alter
  rendering.
- **Hover states:** panes often can't scroll/hover programmatically. Verify by
  enumerating `document.styleSheets` in cascade order (which rule wins for the
  property), then have the human confirm the visual.

## Figma MCP usage that pays off

- `get_metadata` **coordinates are the authoritative spacing spec** — compute
  margins/gaps/landing-Y for every frame from x/y/width/height before trusting
  any eyeballed value. Derive the site-wide spacing system from the master
  canvas (all frames), then validate every page against the same invariants.
- `get_screenshot` returns a URL — `curl` it; raise `maxDimension` only when
  inspecting fine detail.
- `get_design_context` gives exact tokens (font/size/line-height/colors/radii/
  padding/gap) per node — build from these numbers, never from the screenshot.
- **Background colors can be page-specific.** Don't assume the global token:
  sample actual pixels from the frame export (`PIL im.getpixel`) when a
  section's "card" might in fact be the page background.
- **Icon assets: diff the file, not the look.** Download the Figma SVG and
  compare with the deployed one. Classic root cause: same path/color but
  different `viewBox` → stroke-width renders thinner at small sizes. Fix with
  `vector-effect="non-scaling-stroke"` when one asset serves multiple sizes.
