---
name: elementor-from-figma
description: >-
  Use when building or fixing WordPress/Elementor pages from a Figma design, or
  when checking how closely a page matches its design. Extracts exact values from
  Figma, builds in Elementor, measures the result at the frame widths and records
  every deviation. Also use for any WordPress/Elementor build or redesign: MCP
  setup, theme builder, global styles, CSS overrides that do not apply, "user
  still sees the old version" cache problems, accessibility passes and
  pre-launch migration checks. Trigger even when the user does not say "skill":
  "turn my Figma into Elementor", "build my WordPress site", "why doesn't this
  match the design", "help me lay out these pages in Elementor", "connect Claude
  to my WP site". Do NOT use for plain content writing with no layout or building
  component, or for non-WordPress site builders.
license: MIT
metadata:
  version: "0.4.0"
---

# Figma to Elementor, measured

## The fidelity loop

Every section goes through this loop, at each reference width:

1. **Extract** the exact values of each Figma node (box, type, color) into a spec.
2. **Build** the section in Elementor.
3. **Measure** with `scripts/measure.mjs <url> <spec.json>`, and capture with
   `scripts/shoot.mjs`.
4. **Fix** what is off and measure again.
5. **Record** what stays off in the spec's `accept`, with the reason and the value the page has:
   `"accept": { "box.h": { "reason": "longer copy", "value": 80 } }`. If that value
   changes later, the run fails again: fix it, or review the reason and the value.

Boxes and spacing may differ by up to 2px; type and color must be equal. For the
user's review, `scripts/compare-frame.py` puts frame and page side by side.

## What this skill is for

This skill turns Claude into a **build partner** for a WordPress/Elementor site, not
an autopilot. The site is constructed **interactively**: Claude walks the user
through numbered phases, and at each phase it (1) asks targeted configuration
questions, (2) renders a **decision artifact** that records the answers, and
(3) waits for explicit confirmation before running any action that mutates the
site.

WordPress tooling has broad, real access to the site — pages, global settings,
plugins, the database. A wrong assumption executed silently can damage a live
site. The governing principle: **surface every decision, confirm, then act.**

## Core operating principles (apply in every phase)

1. **Staging/local first, always.** Never point mutation tools at a production
   site until the flow has been validated on staging or a local clone. Confirm
   which environment the user is on before the first write.
2. **Search before you configure.** The WordPress MCP ecosystem changes on a
   scale of months (plugins get deprecated, endpoints move, APIs land in core).
   NEVER generate plugin names, package names, endpoint URLs, or `.mcp.json`
   samples from memory. In Phase 0, web-search the current canonical plugin and
   proxy, and verify package existence (npm registry, GitHub release assets)
   before handing the user install commands. Config produced from memory is a
   bug, not a draft.
3. **Ask before you assume.** If a configuration value (colors, breakpoints,
   container widths, plugin choices, credential scope) is not already known, ask.
   Group related questions into one coherent set.
4. **One decision artifact per phase.** Each phase ends with a rendered Markdown
   "config card" capturing what was decided. If the project keeps a decision
   log, the card's decisions and pending actions get committed there — the log
   is the canonical record, chat is not.
5. **Confirm, then execute.** Read/inspect tools before write tools. Never chain
   destructive actions without a checkpoint.
6. **Validate the write path in Phase 0, not Phase 3.** Discovering the MCP
   server exposes only read abilities *after* promising an MCP-driven build is a
   planning failure. Before closing Phase 0, list the discovered
   tools/abilities and confirm at least one write path exists for pages/content.
   Check write paths in this order and record which one the build uses:
   (a) **Elementor's official MCP** (since 2026-09: Elementor + Pro ≥ 4.3,
   wp-admin → Elementor → Elementor MCP). It builds **Atomic (V4) elements**,
   global classes and variables — confirm via discovery that it can edit the
   element types the site actually uses (classic widgets/containers may not be
   covered). (b) Other abilities exposed through the WordPress MCP Adapter.
   (c) Fallback: Claude Code + WP-CLI editing `_elementor_data` with the
   bundled `scripts/` (backup, write, flush built in).
7. **Verify with scripts, not eyeballs — and reuse the bundled ones.** At every
   checkpoint that depends on machine state, run (or hand the user) a script
   that prints ✅/❌ per check instead of asking them to inspect manually.
   Before writing a new script, check `scripts/` (table below): the mechanical
   procedures of this workflow already exist there, tested. Rewriting them per
   project is where the subtle bugs come back.
8. **Build in slices.** Section-by-section, page-by-page. After each slice, the
   user reviews in the live Elementor editor before the next.
9. **Measured, not "close enough."** Every slice is built from the extracted node
   values at the design's reference widths (desktop and mobile), never eyeballed,
   and checked with `scripts/measure.mjs`: up to 2px on boxes and spacing, equal
   type and color. Any deviation that stays (technical constraint, missing asset,
   client request) is recorded with its reason; an unrecorded deviation is a
   defect. Never tell the user a page is identical to the design: report the
   measurements.
10. **Claude reviews its own work visually, in the browser, and fixes it.**
   The human is the last reviewer, not the first. After writing a slice,
   Claude opens the rendered page in a browser tool (e.g. Claude in Chrome or
   any available browser/screenshot MCP), captures it at the desktop and
   mobile reference widths, and compares against the Figma node screenshot.
   Differences found (spacing, type, color, alignment, wrapping) are fixed
   and re-verified in further iterations — repeat until the render matches or
   the remaining gap is documented as an intentional deviation. Only then is
   the slice handed to the user for review. If no browser tool is available
   in the session, say so and ask the user for a screenshot instead of
   skipping the visual check.
11. **Discover, don't guess, tool names.** Call MCP discovery first; never
   hardcode a tool name or widget schema from memory.
12. **Flush the whole cache stack after every write, then warm with CLEAN
   URLs.** Elementor caches compiled CSS (meta + files) and page-cache plugins
   (often two at once) cache full HTML; query-string URLs bypass page caches,
   so a `?warm=` hit warms nothing. A user seeing the pre-fix page while your
   DOM measures correct means a missed cache layer, not a layout bug.
   `scripts/elementor-flush.php` then `scripts/warm.sh <clean urls>`.
13. **A fix that worked once is a rule, not a memory.** When a root cause is
   found (e.g. stroke-drawn icons must be recolored via `stroke`, never
   `fill`), immediately audit every sibling element/page/state for the same
   pattern — same-session. Recurring bugs you already solved are the most
   expensive kind; the list in `references/css-traps.md`
   exists to be checked BEFORE styling work, not after the bug.

## Environment note (read before Phase 0)

MCP work happens where MCP servers are configured — typically **Claude Code,
Claude Desktop, or Cowork**. Web chat can use remote connectors but not local
`.mcp.json` servers, and cannot reach `localhost`. If the user is in web chat,
do not fake tool calls: produce the config cards, exact commands, and
validation scripts for them to run in the right client, and have them report
results back (screenshots or script output).

**Local-environment gotchas (LocalWP and similar):**
- The system PHP usually lacks `mysqli` and cannot see Local's database — a
  globally installed `wp` fails with "missing the MySQL extension" or "Error
  establishing a database connection" while the site runs fine. Use
  `scripts/localwp-wp.sh <site> <wp args>`: it reads Local's `sites.json` and
  runs Local's bundled PHP + wp-cli against the site's DB (socket on
  macOS/Linux; per-site **TCP port** on Windows, where `DB_HOST` is just
  `localhost`). The site must be started in Local first.
- **Prefer DB-free checks first.** Installed plugins are directories:
  `ls wp-content/plugins`. Config flags: `grep wp-config.php`. `wp core
  version` reads files only. Save DB-dependent commands for a working shell.
- Application Passwords over plain HTTP require
  `define('WP_ENVIRONMENT_TYPE', 'local')` in wp-config.php. Check with grep
  before debugging auth.

## Credential hygiene

- Credentials (application passwords, tokens) belong in the client's MCP
  config, never in chat or artifacts.
- **Screenshots are a leak vector.** When asking the user to run commands or
  share screens that could show a config file, warn them in advance to redact
  secrets. If a secret is exposed anyway (pasted or visible in a screenshot),
  say so immediately and have them rotate it — revoke the application password
  and generate a new one — as a tracked pending action.
- Use a dedicated low-privilege user (e.g. `claude-mcp`, role Editor) for MCP
  auth. Escalate to Administrator only for a named reason, consciously, never
  as a default. If discovery ran as admin, flag it and switch. Elementor MCP's
  "Generate Prompt" creates the application password for **whoever is logged
  in** — log in as the dedicated user before clicking it.
- Any `.mcp.json` with credentials goes in `.gitignore` before the first commit.

## The phases at a glance

| Phase | Name | Ends with artifact |
|-------|------|--------------------|
| 0 | Tooling & environment setup + write-path validation | **Stack Setup Card** |
| 1 | Design system alignment (Figma ↔ Elementor globals) | **Design System Card** |
| 2 | Project conventions & guardrails | **Build Conventions Card** |
| 3 | Section-by-section page build (from Figma) | **Page Build Log** (updated per slice) |
| 4 | Content, dynamic data & templates | **Content & Templates Card** |
| 5 | QA, performance, accessibility & go-live | **Launch Readiness Card** |

Run in order for a new build. For an existing site the user may jump in later —
detect where they are, but still confirm the environment before any write.

Per-phase questions, execution steps, and artifact templates:
`references/phase-playbooks.md` — read it when entering a phase.
Elementor CSS and cache traps:
`references/css-traps.md` — read it before styling, and when CSS does not apply.
Tooling specifics (requirements, current MCP stack, troubleshooting):
`references/tooling-setup.md` — read it during Phase 0 or on any connection issue.

## Bundled scripts (`scripts/`, relative to this skill)

PHP files run with `wp eval-file <file> <args>` (via `localwp-wp.sh` on Local).
`.mjs` files run with `node` (22+) and need Chrome.

| Script | Does |
|---|---|
| `localwp-wp.sh <site> …` | WP-CLI for a LocalWP site (Windows/macOS/Linux) |
| `elementor-lib.php` | `require` it in your own eval-files: `efw_get_data`, `efw_find_or_fail` (by element id), `efw_save_data` (backup → `wp_slash` write → read-back), `efw_get/save_settings`, `efw_restore`, `efw_flush` |
| `elementor-tree.php <id>` | Compact outline: element ids, types, linked `__globals__`, classes, custom_css size — read this, not the raw JSON |
| `elementor-backup.php <id>…` / `restore <file>` | Dated JSON dump of both Elementor metas; undo |
| `elementor-css-append.php <id> <marker> <css-file>` | Marker-guarded append to page custom_css (exact-marker match), lists legacy markers/@media, backs up, flushes |
| `elementor-flush.php` | Elementor CSS + element cache + object cache + every page-cache plugin found (Breeze, WP-Optimize, Rocket, LiteSpeed, W3TC, Super Cache, SiteGround, Fastest, Autoptimize) |
| `warm.sh <url>…` | 2 hits per clean URL, prints cache headers/footer; refuses query strings and redirects; exits 1 if any URL failed |
| `shoot.mjs <dir> <url> [W[xH]…]` | Full-page Chrome screenshots at the exact reference widths (default 1440 and 360); fails if the page is laid out at another width |
| `measure.mjs <url> <spec.json> [--md]` | Compares boxes, type, color and icon stroke/fill of each listed element with its Figma values; prints every deviation and exits 1 unless it is accepted with a reason and still has the accepted value |
| `measure-frame.js` | The check behind `measure.mjs`, with the spec format; also runs pasted in DevTools |
| `stretch.mjs <dir> <url> [W…] [--grow 1.3] [--skip sel]` | Makes the visible texts of the open page longer and lists those now cut, off screen, over another text or image, covered, or out of their box; saves a capture; exits 1 on any |
| `stretch-text.js` | The check behind `stretch.mjs`, with its rules; also runs pasted in DevTools |
| `compare-frame.py frame.png page.png out.png` | Figma frame, page and 50% overlay side by side, for human review; gives no verdict |
| `cdp.mjs` | Shared module behind the Node scripts: opens a page in Chrome at an exact width |
| `pixel-diff.py a.png b.png [diff.png]` | "identical" or changed bbox + pixel count — the zero-visual-impact proof |
| `spacing-sweep.js` | Run in the page: y/height/gap/padding per top-level section (header, page, footer; inside `<main>` too) + horizontal overflow |
| `a11y-audit.js` | Run in the page: lang, landmarks, headings, alt, labels, unnamed/mouse-only interactive, icon targets <24px, contrast |
| `migration-audit.php <old-host>` | Old host left in Elementor meta/content/options, mu-plugins to copy, admins and app-password users, search engines blocked |

Backups land in `EFW_BACKUP_DIR` (required off-Local) or `<site>/app/efw-backups` (outside the
web root on Local). A one-off edit is a short eval-file that `require`s
`elementor-lib.php` by its full path in this skill's folder, mutates via `efw_find_or_fail`, then `efw_save_data` + `efw_flush`.

## How to run a phase (the loop)

1. **Announce the phase** in one sentence.
2. **Read the matching section** of `references/phase-playbooks.md`.
3. **Ask the phase's questions** (interactive question tool if available).
   Don't re-ask things already answered in an earlier artifact.
4. **Render the decision artifact**, marking inferred values as assumptions.
   Ask the user to confirm or edit.
5. **On confirmation, execute** — discovery/read first, then writes — narrating
   each action in plain language.
6. **Checkpoint.** Hand the user a validation script (✅/❌) where machine state
   matters; summarize what now exists; commit decisions and pending
   actions to the project's decision log if it has one.

Never collapse steps 3–5 into a single silent action.

## Questioning style

Ask like a senior developer scoping a job. Specific and decision-shaped:

- **Good:** "Your Figma uses a 1240px content frame. Set Elementor global
  content width to 1240px, or keep the 1140px default and scale the design?"
- **Weak:** "What settings do you want?"

Translate for non-technical users ("should these three cards sit side-by-side
on desktop and stack on mobile?"). Cap questions at what actually changes the
build; infer the rest and mark as assumptions.

## The decision artifact

Every artifact contains: **Phase & date/site** header · **Decisions** ·
**Assumptions** (flagged for override) · **Actions to execute** (exact
operations, in order, read-before-write) · **Open questions**. Templates in
`references/phase-playbooks.md`. Short and scannable — working documents, not
reports.

## Safety rails specific to this stack

- Mutation tools are often disabled by default in WordPress MCP servers. If a
  capability is missing, tell the user which ability/tool to enable — never
  work around a guardrail.
- Administrator accounts are off-limits to user-management tools.
- Figma limits MCP reads by plan and seat, and free plans get very few per month.
  If the file lives in the *client's* workspace, the client's plan is what counts.
  Check before planning, and save the first full read.
- Back up before big changes (brand kit apply, bulk settings, template
  overwrite): confirm a restore point exists.

## When something fails

1. Report the actual error in plain language.
2. Check `references/tooling-setup.md` for the matching fix (auth format,
   `.mcp.json` not loading, LocalWP PHP/socket, 404 on endpoint, disabled
   ability).
3. Give the concrete next step. Do not silently retry destructive actions. Do
   not claim success you didn't verify — read back the resulting state before
   telling the user it worked.
