# Phase playbooks

Read the section for the phase you are entering. Every phase ends with its
decision artifact (template sketch at the end of each section).

## Phase 0 — Tooling & environment + write-path validation

**Questions:** environment (local clone / staging / production — refuse writes on
production), MCP stack present, credentials scope (dedicated low-privilege user;
Administrator only with a named reason), where backups go.

**Execute:** check write paths in order (Elementor MCP → MCP Adapter
abilities → WP-CLI + `scripts/`, see tooling-setup.md); discover tools; PROVE
one write path end-to-end on a scratch page (create → read back → delete).
Record which path the build uses and why the earlier ones were skipped (e.g.
"Elementor MCP builds Atomic elements only; site uses classic widgets"). Identify the
FULL cache stack now (Elementor CSS + every page-cache plugin) — you will flush
all of it on every write.

**Card:** environment · Elementor/Pro versions · tools available · validated
write path · cache stack (as listed by `elementor-flush.php`) · credential
user/scope · backup location.

## Phase 1 — Design system alignment

**Questions:** content width, breakpoints, global colors/fonts mapping
(Figma tokens → Elementor globals), webfonts availability.

**Gotchas:** Elementor may not know newer Google Fonts — enqueue via an
`elementor/fonts/additional_fonts` mu-plugin, and validate webfonts by the
`<link id="elementor-gf-*">` tag logged-out, NEVER by local render (installed
fonts mask missing webfonts). Widgets inherit surprising global defaults
(e.g. heading = Primary 96px): give every text widget explicit typography or
zero the kit defaults per page (`--padding/--gap: 0` at page level) so explicit
values win.

**Card:** token map · content width · breakpoints · font strategy (+ mu-plugin
migration note).

## Phase 2 — Project conventions & guardrails

Decide and record: element-ID scheme (stable, human-readable IDs shared across
sibling pages make one CSS fix apply to all); docs set (build log per fix,
living platform-gotchas file, migration checklist); backup-before-overwrite
rule; in the **build log and gotchas file**, resolved items get dated marks,
never deleted (that history is the point); do-not-touch list
(production plugins, users, settings outside the design kit).

**Card:** ID scheme · docs paths · guardrails list.

## Phase 3 — Section-by-section build (from Figma)

Slice loop: extract exact node values (`get_design_context` + `get_metadata`
coordinates) into a measurement spec, one per reference width → build/patch →
cache cycle → `scripts/measure.mjs` and `scripts/shoot.mjs` at both widths → fix
→ record what stays off → hand to user. The spec format is at the top of
`scripts/measure-frame.js`. Give each measured widget its own CSS class and use
it as the selector: Elementor can change element ids when a template is
imported.

**Mobile is a redesign, not a reflow.** Figma mobile frames routinely change
structure (grid columns, card anatomy, overlays instead of swaps, per-page
background colors). Read the mobile frame as its own spec; never assume the
desktop layout "shrunk". Scope every fix `@media(max-width:<bp>)` /
`(min-width:<bp>)` and re-screenshot BOTH breakpoints after each slice —
a structural data edit (adding/removing widgets) renders on BOTH breakpoints;
hide per-breakpoint when only one design wants it.

**A clean spec only proves the width it measured.** A column that is 320px in a
360px frame fills the screen: build it as `100%`, not `320px`, or it stays narrow
on a 412px phone while the spec still passes. Once both frames are clean, run
`scripts/shoot.mjs` at 320, 412, 768, 1024 and 1280 too: it reports horizontal
overflow, and the captures show columns that did not grow or shrink.

**A clean spec only proves the text it measured.** The client will write longer
titles. Once both frames are clean, run `scripts/stretch.mjs <dir> <url>` at the same
widths: it makes the visible texts 30% longer in the open page, without saving, and lists
what is cut, off screen, over another text or image, or out of its box. Open the
captures even when nothing is listed: uneven cards and a button touching an edge are
not. Fix the layout, not the text: fixed heights become `min-height`, and decoration
placed with `position: absolute` under a text goes into the flow. A text that will
never change can be left out with `--skip`, recorded with its reason. Not covered: closed
menus, tabs and hidden slides, form fields and `<input>` buttons, moving strips, and
one very long word. Rotated text is not checked for overlap, and a pinned header only
against itself. Read which texts the command left alone.

### Elementor traps

Read [css-traps.md](css-traps.md) before styling the first section: 14 CSS traps
and the stale cache one, each with symptom, cause and fix.

**Custom interactive components (scripts you write — accordions, overlays,
card grids): ship accessibility in v1.** `tabindex="0"` + `role="button"` +
`aria-expanded` (or `role="dialog"`+`aria-modal` with focus moved in on open
and restored on close) + Enter/Space handlers. Retrofitting after an audit
costs a full cycle; adding it at build time costs minutes. When retrofitting
anyway, prove zero visual impact with a before/after screenshot pixel-diff.

**Artifact:** Page Build Log entry per fix — root cause, exact values, Figma
node, commit hash. New platform gotcha → the living gotchas file, same day.

## Phase 4 — Content, dynamic data & templates

Placeholders are tracked blockers, not silent gaps: mark client-pending content
(`[Bio for X: to be provided]`) visibly and list each in the log. Interactive
behaviors defined only as Figma variants/prototype need a content+state spec
before wiring; record "spec ready, blocked on content" explicitly.

**Card:** content inventory · placeholders/owners · dynamic bindings · template
conditions.

## Phase 5 — QA, performance & go-live

**Spacing double-check (cheap, catches systemic bugs):** derive the canonical
system from the Figma master canvas coordinates (frame margins, first-section
landing Y, inter-section gaps), then run `scripts/spacing-sweep.js` in the
page at each reference width: per top-level section (header, page, footer)
`y/h/gapAbove/padding/inner padding`, plus horizontal overflow. Numbers, not
eyeballs. Headless screenshots of every page at both widths (`shoot.mjs`),
stitched into contact sheets, for the visual pass.

**Regression rule:** after ANY fix batch, re-verify the OTHER breakpoint and at
least one sibling page (shared IDs mean shared blast radius).

**Accessibility pass (WCAG 2.1 AA — run before content freeze):**
`scripts/a11y-audit.js` in the page, once per layout, covering: `html lang` · landmarks · heading sequence · img
alt · form `label[for]` · unnamed interactive (`a`/`button` with no
text/aria-label/img-alt) · mouse-only interactive (`cursor:pointer` +
`tabIndex<0`, not inside a/button/role=button) · icon targets <24px on both
sides · contrast ratios from `getComputedStyle` with ancestor-walk for the
effective bg (text over background images is skipped — check those on the
screenshot). The
usual custom-component findings (keyboard, dialog semantics, focus) trace back
to the Phase 3 rule above. Fix batches that must not change rendering get the
pixel-diff proof. Enlarge icon hit areas visually-neutrally with
`padding:Npx; margin:-Npx`.

**Performance pass (what's measurable locally):** per-page transfer with
`Accept-Encoding: gzip` (parse HTML for assets + add JS/CSS-injected bg
images the parser can't see). Typical findings: JS-set bg images serving
originals ([background photos trap](css-traps.md#background-image-size) — swap to WP variants), icon-font stacks loaded
for one glyph, builder-plugin JS on pages that don't use it, unoptimized
decorative SVGs. Apply what's content-level in the clone; plugin/config
changes (dequeues, experiments, CDN) go on the migration card as production
recommendations with the clone's numbers as baseline.

**Migration checklist (adapt per project):**
1. Confirmed backup before anything.
2. Remove/demote the local-only admin MCP user and revoke its application
   passwords (the audit lists admins and app-password users).
3. Migrate mu-plugins (fonts!) — they are not part of the theme.
4. Run `scripts/migration-audit.php <old-host>` before and after. Absolute
   local URLs hide in **html-widget scripts** and **custom_css url()**
   — naive search-replace misses them. Relativize to root-relative paths
   before migration, or run `wp search-replace` including postmeta; then grep
   `custom_css` and html widgets for the old host to confirm zero.
5. `wp-content/uploads` is gitignored — file-level fixes (edited SVGs) travel
   by file copy, not git.
6. Post-migration: full cache cycle on the target + logged-out webfont check.

**Card:** Launch Readiness — sweep results table · regression status ·
migration checklist state · deferred-to-production decisions (form SMTP, cache
plugin choice, etc.) each with its reason.
