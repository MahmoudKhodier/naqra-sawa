# Review tools (Windows + WSL2 Ubuntu)

These tools use the fake Supabase and a throwaway Postgres, never the live service. They are deliberately
absent from `run-all.sh`. Run from PowerShell with the repo already checked out:

```powershell
wsl -d Ubuntu --cd "E:\Projects\Fun Apps\Niqraa Sawa\app" -- bash -lc 'export NODE_PATH=$(npm root -g); env OUT=/mnt/e/Projects/Fun\ Apps/Niqraa\ Sawa/polish/cov-shots GROUPS=reader THEMES=light node tests/e2e/polish-shots.js'
wsl -d Ubuntu --cd "E:\Projects\Fun Apps\Niqraa Sawa\app" -- bash -lc 'export NODE_PATH=$(npm root -g); env OUT=/mnt/e/Projects/Fun\ Apps/Niqraa\ Sawa/polish/cov-checks GROUPS=reader node tests/e2e/polish-checks.js'
```

Use `env GROUPS=…`: **Bash reserves `GROUPS`**, and a bare `GROUPS=reader node …` silently fails to pass
the requested filter. The escaped spaces above also survive PowerShell's native argument handling.

| Option | Captures | Measurements |
| --- | --- | --- |
| `GROUPS` | `core,reader,stress,states` by default | same |
| `LANGS` | `eg` by default | `eg,ar,en` by default |
| `THEMES` | `light,dark` by default | same |
| `ONLY` | JavaScript regex on screen names; e.g. `ONLY=sideways` | same |
| `OUT` | output directory | output directory |
| `STRICT=1` | not applicable | exit 1 if measurements find violations |
| `CLOCK` / `SEED` | reference date / deterministic fixture seed | same |

For a complete round remove `GROUPS=reader`; for a quick landscape review add `ONLY=sideways`. Selecting
an unknown group/language/theme or a filter matching no screen fails. A filter on a legacy screen still
executes legacy navigation dependencies so its framing and numbering stay comparable. New groups skip
unselected screen drivers. Each run has about 30 seconds of fixture setup/one-time celebration consumption.

## Capture inventory

`polish-shots.js` and `polish-checks.js` both walk `polish-shared.js` + `polish-extra.js`.

* `core`: all legacy frames, including the original reader frames and celebration moments. Names are
  independently inventoried in `polish-core.json`; existing navigation, screenshot waits, scroll increments,
  numbering, lettered inserts, and viewport flags were retained.
* `reader`: 200–219, `reader-use-{upright,sideways}-{tools,highlight-made,note,contents,notes,eye,menu,heading,book,zoom}`
  plus 238–239 `reader-use-{upright,sideways}-highlight-tool` (22 base screens). The highlight is dragged on
  an exposed end of a real PDF text line, saved, checked for a rendered highlight,
  then removed. Heading uses the app's heading editor with a real page/line. Every driver starts independently.
* `stress`: 220–231, `stress-{book-title,race-15,board-15,members-15,progress-15,plan-calendar,plan-list,news-long,news-reply,reader-long,reader-reply,notebook-many}`
  (12 base screens). Long mixed-direction/unbroken title and author, 15 actual members, long names, a 360-page
  metadata-only book with 90 portions, long note + reply, and 70 extra notebook notes. Large list/grid screens
  also capture up to three screenfuls (`-2`, `-3`); their IDs remain the same within each base screen.
* `states`: 232–237, `state-{reader-preparing,reader-no-file,offline-reaction,upload-failed,signin-error,invite-invalid}`
  (6 base screens). Uses real handlers: a gate around PDF decoding holds the preparing overlay; a book without
  parts shows its existing file error; browser offline mode queues a reaction and shows its toast; a 503 on the
  book storage upload shows the app's error; a wrong OTP and bad invite show their existing errors.

The new groups follow the legacy run, and stress data is installed only after **all** legacy languages finish.
The clock fixes the calendar `new Date()` (default 2026-11-15 10:00 Cairo), leaving timers/performance running.
`Date.now()` advances monotonically from that reference: freezing elapsed time prevents the reader's
post-long-press click guard from expiring and changes its gesture behaviour. Member UUIDs,
browser random choices and document IDs are seeded; browser crypto is left intact. Extra members are seeded
in the fake's tables instead of keeping ten more browser contexts running. The five original phones still
write their data through the app as before. Run each tool as a fresh process.

`capture-manifest.json` records the independent required base names for every selected language/theme,
exact expected filenames (including discovered scroll continuations), successful writes, missing captures,
errors, and scoped allowed console diagnostics. A stale image cannot satisfy this run. Each continuation
is required once scrolling discovers it, up to the existing per-screen cap; page counts can legitimately
change with language or CSS. Missing captures and unexpected console/page errors exit 1. Known harmless
external-host 404s and optional favicon resource errors are documented in `polish-audit.js`. Deliberate
fault endpoints are allowed only during their state capture; page exceptions are never allowed.
If reusing an output folder, review only the current manifest's completed files; unrelated older images
are retained so selecting one group does not erase another group's pictures.
For new groups with horizontal page overflow, capture uses an explicit document clip matching the physical viewport.
Playwright's default clip can otherwise be offset into blank space by Chromium's RTL document coordinates.
The viewport and pixel scale stay the same; legacy screenshot calls are untouched.

No dedicated offline banner exists: the reaction toast and optimistic pending state are the visible
behaviour. There is no distinct expired-invite screen (the same failure toast handles it), and the fake has
no invite-expiry fixture. The preparing overlay covers slow PDF first paint; there is no separate skeleton
frame. Save errors vary by action, so this inventory captures upload failure and queued offline reactions,
rather than inventing a generic failed-save screen. These limits are also in the manifest.

## Reading measurements

`polish-checks.json` contains violations **per screen**, a selector, actual value, expected threshold, and
`{x,y,w,h}` in CSS pixels. `polish-checks.txt` gives counts, the ten worst items, and landscape reader metrics.
`checks-manifest.json` applies the same coverage/error validation without requiring images. Violations
exit 0 unless `STRICT=1`; missing coverage or unexpected browser errors always exit 1.

* Overflow compares document/main scroller dimensions, including the reader scroller and active sheet.
  Reader zoom intentionally permits horizontal panning; its overflow is still reported as a measurement.
* Clipping includes hidden horizontal text, line clamp and leaf text clipped vertically. Intended truncation
  is narrowly documented in `polish-ellipsis.json`; allowed findings remain in the report's `skipped` list.
* The visible text floor is 13 CSS px. PDF text is rasterized, so it is not a DOM font/contrast finding.
* Targets include padding, associated labels, and expanded pseudo-element hit areas **only if hit-testing
  confirms them**. Disabled, hidden and covered targets are excluded. This is geometric measurement, not
  proof that an action's JS handler works. Links/actions without `href`/`data-act` are outside this inventory.
* Contrast resolves browser colours and alpha-composites backgrounds in hit-tested paint order, including
  positioned siblings. Images/gradients, filters, blending and group opacity are explicitly skipped with
  reasons instead of guessed. This measures DOM text colour, not glyph antialiasing or PDF canvas pixels.
* Overlaps record intersections of text/targets with visible navigation or reader bars. Deliberately
  scrollable content passing behind a bar can be reported: inspect the selector, rect and scroll context.
* Landscape metrics give the union of side-rail widths, its share of viewport width, tool hint rects, partially visible text
  lines and fully visible lines, using the PDF reader's real line extraction and current trim band.

Counts are repeated observations per frame/theme/language, not unique app defects. The ten-worst ranking
is a review heuristic; selectors and measured values are the evidence. CSS edits in another process can
change findings during a round.

Calibration (no app or database needed):

```powershell
wsl -d Ubuntu --cd "E:\Projects\Fun Apps\Niqraa Sawa\app" -- bash -lc 'export NODE_PATH=$(npm root -g); env OUT=/mnt/e/Projects/Fun\ Apps/Niqraa\ Sawa/polish/cov-calibration node tests/e2e/polish-tooling-test.js'
```

Legacy emulation remains 390×844 at 2× with desktop pointer semantics; new landscape frames are 844×390 at
2×. For a future **separate** touch round, `hasTouch: true, isMobile: true` would change pointer type, hover,
selection and viewport-meta behaviour. Do not mix that with the historical image comparison set.
