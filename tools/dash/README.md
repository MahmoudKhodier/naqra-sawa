# Developer dashboard (`tools/dash`)

A read-only report of the live app for its developer, made on the PC: the summary, alarms, free-plan limits,
activity, features, members (email, activity, features, plan and purchases), circles, payments, deploys and the Google
Play checklist. One self-contained page (Arabic, works offline) plus `data.json`.

The page is laid out like a control panel (`page.mjs`): a side menu on the right with each section and its alarm count
(a top menu under 900px), a top bar with the refresh time, the alarm counts and a light/dark button (the system's unless
pinned; kept in the browser), KPI tiles with the change since last week (▲/▼) and a trend line, the free-plan limits
as dials with the 70% / 90% thresholds, charts in inline SVG, and dense tables (sticky headers, sort by any column, a
filter box each, zebra rows). An alarm counts in a section by its `area` (`AREA_SEC` in `page.mjs`). Spec:
`.ui-climb/notes56/dashboard/spec.md` Part B. The database side (schema `report`, role `naqra_report`) is in
`supabase/migrations/20261210000000_report.sql` and `supabase/setup/report-role.sql`.

## Run it

- Double-click `tools\dash\dash.cmd` (or its desktop shortcut «لوحة نقرأ سوا»): it runs the generator in WSL and opens
  the page. On a failure it says why in Arabic and opens the last page made, if any.
- In WSL: `node tools/dash/report.mjs` (Node 24, no npm packages; needs `psql`).
- Just the look, with made-up people: `node tools/dash/report.mjs --sample` → `tools/dash/out/` (gitignored).
- Tests: `NODE_PATH=$(npm root -g) node tools/dash/test.mjs` (sample, empty and missing data; in Chromium too when
  Playwright is on `NODE_PATH`). Pictures of the sample page (1440×900, 1280×800, 390×844, light and dark):
  `NODE_PATH=$(npm root -g) node tools/dash/shots.mjs`.
- One part of the last `data.json`, chat-sized (the `naqra-dash` skill uses it): `node tools/dash/ask.mjs brief`
  (also `alarms summary limits members member <email|nick> features circles daily retention deploy checklist errors`;
  `--sample` reads the sample's).
- `make-sample.mjs` writes `sample.json` again (deterministic). Keep it to made-up `@example.com` people.

## What it reads

- The database, read-only: every view of `report` (`members`, `circles`, `daily`, `features`, `member_features`,
  `limits`, `retention`, `migrations`) as JSON with `psql service=naqra_report`. The connection lives only in
  `~/.pg_service.conf` (section `[naqra_report]`: Session pooler host, port, `dbname=postgres`,
  `user=naqra_report.<project ref>`, `sslmode=require`) and the password only in `~/.pgpass` (mode 600), both in WSL.
  Never a host, user or password in this repo. No service → a short Arabic how-to and exit code 2; can't connect → the
  page is still written with a red alarm, exit code 3.
- GitHub (`MahmoudKhodier/naqra-sawa`): the last runs of `pages`, `android`, `migrate` on main and of
  `keep-signing-key`, its last successful run, the `android-latest` release, and the migration files on main, through
  `gh.exe api` (WSL interop), else the public API with no token, else «مش متاح».
- From the repo: feature names from `site/js/usage.js` (`Use.KEYS`), the checklist from `docs/RELEASE-CHECKLIST.md`.
- Limits and alarm thresholds are constants at the top of `report.mjs` (`LIMITS`).

## Where the output goes

`E:\Projects\Fun Apps\Niqraa Sawa\dashboard\` (`index.html`, `data.json`), beside the app folder, outside the repo
(`NAQRA_DASH_OUT` or `--out DIR` to change it). The sample goes to `tools/dash/out/`.

## Privacy rules

- The live page and `data.json` hold members' emails and per-person activity. They stay in that folder on this PC.
- Never commit them, copy them into the repo or `.ui-climb/`, attach them to a task or a delegated agent's brief, or
  paste them into an outside service. Screenshots for reviews come from `--sample` only.
- Everything here is read-only: the role can't write, and the generator only runs `select`s.
