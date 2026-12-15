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

Slice loop: extract exact node specs (`get_design_context` + `get_metadata`
coordinates) → build/patch → cache cycle → self-review in browser at both
reference widths → fix → hand to user.

**Mobile is a redesign, not a reflow.** Figma mobile frames routinely change
structure (grid columns, card anatomy, overlays instead of swaps, per-page
background colors). Read the mobile frame as its own spec; never assume the
desktop layout "shrunk". Scope every fix `@media(max-width:<bp>)` /
`(min-width:<bp>)` and re-screenshot BOTH breakpoints after each slice —
a structural data edit (adding/removing widgets) renders on BOTH breakpoints;
hide per-breakpoint when only one design wants it.

### Elementor CSS override traps (each cost a real debugging cycle)

| Trap | Reality / fix |
|---|---|
| Boxed container padding | Lives on `.e-con-inner`, and padding on the outer `.elementor-element-*` **adds to it** (16 outer + 36 inner = 52). Detect with `:scope > .e-con-inner`; target the inner. Also: `.e-con-inner` keeps desktop padding on mobile — zero it explicitly. |
| Widget top-margin | Often sits on `.elementor-widget-container`, not on `.elementor-element` — selector must match the node that carries the margin. |
| Flex gap vs collapsed children | `gap` is consumed by height-0 children (collapsed accordion desc still occupies a gap slot). Collapsed-but-present ≠ `display:none`. |
| gap + child margin | They **sum**; pick one mechanism. |
| `<br>`-lists | A single `<p>` with `<br>` ignores flex-gap — set pitch via `line-height = line + gap`. |
| Comma selector lists | `A,B,C .desc{...}` applies `.desc` only to `C` — expand the suffix per item (generate via loop). Symptom: effect works only on the last element. |
| Stroke-drawn icons | Arrow/check icons are open paths with `stroke:var(--stroke-0,...)` and `fill="none"`. Recoloring = `path{stroke:...}`. Setting `fill` does nothing — and forcing `svg{fill:<color>}` FILLS the open path into a solid blob. This one recurred 4× in one project: audit every button/icon state (default AND `:hover`) the first time. |
| One icon, many sizes | Same SVG at 36px (desktop) and 16px (mobile) scales stroke-width down (~0.9px = "washed out"). `vector-effect="non-scaling-stroke"` keeps 2px at every size. |
| `transform` for centering | Collides with Elementor's own `transform: scaleY()` open/close animations — the widget freezes. Center with `left/right`/`margin` on animated elements. |
| `width:max-content` + hover bold | Recomputes on hover → container resizes. Fix width to the measured bold width. |
| Dropdown item borders | Elementor nav items ship a default `border-left: 8px solid currentColor` — reset all four borders when restyling. |
| Legacy custom_css | Old blocks (with their own markers and `@media`) may fight yours; your marker-guard may collide and skip. Grep first; append last with `!important`. |
| Global typography lives in `__globals__` | Checking `settings.typography_typography` gives a false negative — the global link is in `settings.__globals__`, and the generated CSS targets the element **class** (tag-agnostic). Consequence: swapping a heading's `header_size` (h3→h2) with a linked global does NOT restyle. Prove with a test element in the same context + pixel-diff; don't hardcode values to "pin" typography that's already pinned by class. |
| JS-set background images bypass responsive images | A photo set via `style.backgroundImage` (or container bg) gets no `srcset` — the ORIGINAL ships to every device. WordPress already generated sized variants: reference the right one explicitly (retina = 2× the largest rendered CSS size). Six full-size portraits = hundreds of KB wasted silently. |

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
originals (see Phase 3 trap — swap to WP variants), icon-font stacks loaded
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
