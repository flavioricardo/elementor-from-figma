# Longer Text Check Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A bundled command that lengthens the visible texts of a page and reports what breaks.

**Architecture:** `stretch-text.js` runs in the page and returns data; `stretch.mjs` opens Chrome through `cdp.mjs`, runs it per width, prints lines and saves a capture. Same split as `measure-frame.js` and `measure.mjs`.

**Tech Stack:** Node 22, Chrome over CDP, `node:test`. No npm dependency.

**Spec:** `docs/superpowers/specs/2026-12-31-stretch-text-design.md`

## Global Constraints

- Public content in English. No runtime npm dependency.
- Defaults: widths 1440 and 360, grow 1.3. Exit 1 on a problem or a failed page.
- `demo/home.json` and `demo/results/` are generated, never edited by hand.
- Version 0.3.0 in `plugin.json`, `marketplace.json`, `SKILL.md` and `CHANGELOG.md`.
- Never write "pixel perfect" or promise an identical page.

## Review Focus

- A page already broken before the text grows: old problems are not reported as new (Task 1).
- A page that re-renders its text: reported as not tested, not as clean (Task 1).
- Tight line height (`line-height: 1` or less) in a clipping box: not `cut` (Task 1).
- Images behind text on purpose, as a hero background `<img>`: not reported (Task 1).
- A bad `--grow` or `--skip` value: usage error, never a clean run (Task 2).

---

### Task 1: The check in the page

**Files:**
- Create: `skills/elementor-from-figma/scripts/stretch-text.js`
- Create: `tests/fixtures/stretch.html`, `tests/stretch.test.mjs`

**Interfaces:**
- Produces: `window.stretchText({ grow = 1.3, skip = '' }) -> Promise<{ width, grow, stretched, kept, rewritten, problems, warnings }>`. `problems` and `warnings` are arrays of `{ problem, text, element, detail }`. `problem` is one of `cut`, `off screen`, `over text`, `over image`, `out of box`; in `warnings` it is `shortened`. `kept` counts logo and `--skip` texts, `rewritten` the texts the page put back.

- [ ] **Step 1: Write the fixture.** One absolutely placed block per case, each with an id, so cases do not touch: `#cut` (fixed width, `overflow: hidden`, `nowrap`), `#off` (`nowrap`, right edge near the page side), `#label` beside `#value`, `#photo-text` above an absolute `<img id="photo">`, `#box` (background, fixed width, `nowrap`), and the ones that must stay silent: `#fluid`, `#logo`, `#home` (link to `/`), `#price` ("$ 390"), `#ellipsis`, `#scroll`, `#rotated` next to a text, `#already-cut`, `#tight` (`line-height: .9`, clipping box that grows), `#on-photo` (text over an image from the start), `#hidden`, `#rerender` (a MutationObserver restores the text).

- [ ] **Step 2: Write the failing tests**

```js
const found = (report) => Object.fromEntries(report.problems.map(({ element, problem }) => [element, problem]));

test('reports each text that breaks, once', async () => {
  assert.deepEqual(found(await stretch()), { 'p#cut': 'cut', 'p#off': 'off screen', 'p#label': 'over text',
    'p#photo-text': 'over image', 'p#box': 'out of box' });
});
test('an ellipsis is a warning', async () => {
  assert.deepEqual((await stretch()).warnings.map(({ element, problem }) => [element, problem]), [['p#ellipsis', 'shortened']]);
});
test('text grows by the asked amount; logo, prices and skipped text stay', async () => {
  const report = await stretch({ grow: 1.5, skip: '#fluid' });
  assert.equal(await text('#cut'), 'Twenty characters ok Twenty ch'); // 20 characters, then 30
  for (const [id, same] of [['#logo', 'Brand'], ['#home', 'Home'], ['#price', '$ 390'], ['#fluid', FLUID]]) assert.equal(await text(id), same);
  assert.equal(report.kept, 3);
});
test('text the page writes back is counted', async () => assert.equal((await stretch()).rewritten, 1));
test('an invalid skip selector throws', () => assert.rejects(stretch({ skip: '((' }), /selector/));
```

`stretch(options)` opens the fixture anew at 1440, since a run changes the page.

- [ ] **Step 3: Run** `node --test tests/stretch.test.mjs`. Expected: FAIL, `stretch-text.js` not found.
- [ ] **Step 4: Implement.** Collect visible text nodes, record problems and overlaps per text, grow, wait two frames and any finite animation, record again, keep the difference. Lines come from `Range.getClientRects()`. Horizontal limit 2px; vertical limit 0.35 of the font size. Growth is `(' ' + text).repeat(n).slice(0, Math.round(length * (grow - 1)))`, trimmed at the end.
- [ ] **Step 5: Run** the same command. Expected: PASS.
- [ ] **Step 6: Commit** `feat: find what breaks when the text gets longer`

### Task 2: The command

**Files:**
- Create: `skills/elementor-from-figma/scripts/stretch.mjs`
- Modify: `skills/elementor-from-figma/SKILL.md` (scripts table), `tests/stretch.test.mjs`

**Interfaces:**
- Consumes: `stretchText` from Task 1; `openPage` from `cdp.mjs`.
- Produces: `node stretch.mjs <out-dir> <url> [width...] [--grow n] [--skip selector]`.

- [ ] **Step 1: Write the failing tests:** on `stretch.html` it exits 1, prints `cut` and `p#cut`, and writes a `-1440-long.png`; on `page.html` it exits 0 and says how many texts grew; `--grow 1`, `--grow x`, `--skip` without a value and an unknown `--flag` exit 1 with `usage:`; a 404 exits 1.
- [ ] **Step 2: Run** `node --test tests/stretch.test.mjs`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** with `parseArgs` from `node:util`; one line per finding: `❌ 360 cut: "Sign in" (a.button) 38px hidden by nav.top`. Print the notes of `openPage`, `kept` and `rewritten`.
- [ ] **Step 4: Add** both scripts to the table of `SKILL.md`.
- [ ] **Step 5: Run** `npm test`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: add stretch.mjs`

### Task 3: Real pages, then the demo fix

**Files:**
- Modify: `demo/build/page.css`, `demo/build/make-page.mjs`, generated `demo/home.json` and `demo/results/`
- Modify: `demo/README.md`

- [ ] **Step 1: Run on the demo site as it is**, widths 1440 1024 768 360, grow 1.3 and 2. Expected: `over image` at 360. Anything else: look at the capture and decide if it is a defect or a false alarm. A false alarm becomes a fixture case and goes back to Task 1.
- [ ] **Step 2: Run on the live page** named by Flávio in chat, both growths, same rule. Do not name it in the repo.
- [ ] **Step 3: Fix the demo.** Mobile wheel: `position: relative !important; left: auto; top: auto; flex-shrink: 0; margin: 52px 0 -166px calc(50% - 240px)`. Desktop hero: `padding: sides(64, 40)`, keeping the mobile padding.
- [ ] **Step 4: Regenerate** `home.json`, back up the demo page, load the new tree with the bundled scripts, flush, and run `demo/build/make-results.mjs`. Expected: 467 and 444 ok, 0 off, no overflow, no accessibility finding.
- [ ] **Step 5: Run `stretch.mjs` again** on the demo at the four widths, both growths. Expected: exit 0. Look at every capture.
- [ ] **Step 6: Record** in `demo/README.md` what was run and what it does not cover. Run `npm test`. Commit `fix: let the demo hero grow with its text`

### Task 4: Docs and release

**Files:**
- Modify: `SKILL.md`, `references/phase-playbooks.md` (Phase 3, after "A clean spec only proves the width it measured"), `README.md`, `CHANGELOG.md`, `STATE.md`, the version files

- [ ] **Step 1:** Phase 3 says to run `scripts/stretch.mjs` once both frames are clean, to open the captures even with no findings, and to fix the layout instead of shortening the text. README: one line under "What it does", one under "Limits".
- [ ] **Step 2:** Version 0.3.0 everywhere; changelog in the present style.
- [ ] **Step 3: Run** `npm test`. Expected: PASS.
- [ ] **Step 4: Commit** `docs: document the longer text check (0.3.0)`, then code review, PR, and a green `ci` on the last commit. Merge and release only with Flávio's yes.
