---
name: naqra-dash
description: Answer the owner's questions about the live نقرأ سوا app from the developer dashboard — numbers, users, members (who, emails, activity), usage and features, free-plan limits, alarms, deploys and workflow runs, the APK, migrations, payments, and the Google Play release checklist. Use when the owner asks things like «كام واحد بيستخدم التطبيق؟», «مين نشط؟», «إيه أكتر ميزة بتتستخدم؟», «فيه حاجة واقعة؟», «قربنا من الحد المجاني؟», «إيه اللي فاضل قبل جوجل بلاي؟», "how many users", "who is active", "usage stats", "are we near the limits", "did the deploy work". Read-only.
---

# نقرأ سوا developer dashboard

The dashboard is a read-only report the PC makes from the live database (schema `report`, role `naqra_report`) and
GitHub: `tools/dash/report.mjs` (see `tools/dash/README.md`). Its output is outside the repo:

- page: `E:\Projects\Fun Apps\Niqraa Sawa\dashboard\index.html`
- data: `E:\Projects\Fun Apps\Niqraa Sawa\dashboard\data.json` (WSL `/mnt/e/Projects/Fun Apps/Niqraa Sawa/dashboard/data.json`)

## Steps

1. **Refresh, unless `data.json` is under an hour old.** Check its `generated_at` (or the file's time). To refresh,
   run from PowerShell (use `-e`, so WSL passes the command as is):

   ```
   wsl.exe -d Ubuntu --cd "E:\Projects\Fun Apps\Niqraa Sawa\app" -e bash -lc "node tools/dash/report.mjs"
   ```

   Exit 0 = fresh. Exit 2 = the `naqra_report` connection isn't set up on this PC yet: tell the owner in one line and
   answer from the old `data.json` if there is one (say how old it is). Exit 3 = couldn't reach the database (wrong
   password, or the project is paused): say so; GitHub parts may still be fresh. Never ask for or type a password.
2. **Answer from `data.json`, short, in Egyptian Arabic, numbers first** («١٢ عضو، ٩ نشطين الأسبوع ده…»), with Arabic
   digits like the app. Don't read the whole file into the chat when a part will do; pull what the question needs
   with `tools/dash/ask.mjs` (start with `brief`: its age, the red/amber alarms and the summary):

   ```
   wsl.exe -d Ubuntu --cd "E:\Projects\Fun Apps\Niqraa Sawa\app" -e bash -lc "node tools/dash/ask.mjs brief"
   ```

   Other parts: `alarms`, `summary`, `limits`, `members`, `member <email or nick>`, `features` (Arabic names, never-used
   ones last), `circles`, `daily` (last 30 days), `retention`, `deploy`, `checklist`, `errors`. Exit 2 = no
   `data.json` yet. For anything else, read `data.json` itself. Where things are:
   - `alarms[]` — `{level: red|amber|ok, area, text}` (text already in Arabic); red first.
   - `summary` — members, `new_7d`, `active_today`, `active_7d`, `active_30d`, `activity_change_7d/30d` (relative),
     circles, `circles_active_7d`, `pages_7d` / `pages_prev_7d`, `paying`, `revenue_month`, `revenue_all`, `purchases`.
   - `db.views.members[]` — `email, nick, signed_up, last_sign_in, last_active, circles[{name, role, joined}],
     pages_total, pages_30d, days_read_30d, notes, msgs, pics, voice, books_added, features_30d{key: n}, plan,
     purchases, spent`.
   - `db.views.features[]` — `key, users_30d, uses_30d, circles_30d, users_all, last_day, weekly[]`; Arabic names in
     `keys.names[key]`. `db.views.member_features[]` — `uid, key, n_30d, n_all, last_day`.
   - `db.views.circles[]`, `db.views.daily[]` (180 Cairo days), `db.views.retention[]`, `db.views.limits[0]`
     (`db_bytes, storage{bucket: bytes}, auth_users, mau, emails_1h, emails_24h, last_write`), `limits` (the plan's
     caps used for the alarms), `db.views.migrations[]`.
   - `github` — `runs{pages, android, migrate, keep-signing-key}`, `signing_last_success`, `release`,
     `migration_files`. `ok: false` / `null` = GitHub wasn't reachable.
   - `checklist.items[]` — `{group, text, done}` from `docs/RELEASE-CHECKLIST.md`.
   - `db.errors` — views that couldn't be read; say which part is missing rather than guessing.
3. **Offer to open the page** in one line («أفتحلك الصفحة؟»). On yes: `Invoke-Item "E:\Projects\Fun Apps\Niqraa Sawa\dashboard\index.html"`.

## Rules

- Emails and anything about one member stay in the owner's own chat. Never put them in a delegated task or agent
  brief, a commit, a file in the repo (including `.ui-climb/`), an issue or PR, or any outside service. A delegate that
  needs numbers gets totals only, no emails or per-person rows.
- Read-only: this skill never changes data, never runs SQL other than the generator's `select`s, never edits the
  live database, GitHub settings or the checklist on its own (marking a checklist item done is a repo edit the owner
  asks for separately).
- Pictures of the page for reviews come only from `node tools/dash/report.mjs --sample` (made-up people).
- If the numbers look wrong, say what looks off and where it comes from (`report.<view>`); don't patch it here.
