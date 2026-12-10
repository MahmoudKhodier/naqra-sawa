# The usage counter: privacy lines (ready for the policy and the Play form)

The app has no privacy policy yet and is not on Google Play yet (`docs/ANDROID.md` §5). These lines are kept here so they
are ready on the day. The app itself shows only the Settings help (Settings › «عن التطبيق» › «ساعدنا نحسّن التطبيق» › «؟»).
What the counter does: `CLAUDE.md`, sections «The usage counter» and «Developer dashboard»; spec
`.ui-climb/notes56/dashboard/spec.md`.

## What is collected

- **Feature keys and counts, per day, linked to the account.** For example: "on 8 December this account opened the
  pen 3 times and the contents once". The keys are a fixed list in the app (`Use.KEYS` in `site/js/usage.js`); nothing
  else can be sent. Each row holds the circle, the account's id, the day, the feature key and a count.
- The keys name screens and tabs opened, buttons and tools used, and the look picked: the app's theme (light / dark /
  system, once a day), the page colour and the reading view. Never which book, page, person, picture or words.
- It is sent at most every 6 hours, only while the switch is on.

## What is never collected

Your words, notes, highlights, book titles or book contents, messages, pictures, voice notes, or anything you type.
No device id, no advertising id, no location, no third-party analytics SDK.

## Who sees it

**Only the developer**, on their own PC, in a read-only report. There it is shown together with the account's email,
activity totals (for example pages read and notes written), and the account's plan and purchases (today everyone is on
the free plan and there are no purchases). Nobody else sees it: not other members, not the circle's owner, and it is
not readable through the app's API. It is never sold or shared.

## How long it is kept

- Daily counts are kept for **400 days**, then deleted.
- **Deleting the account deletes its counts** at once; deleting a circle deletes that circle's counts.

## Turning it off

Settings › «عن التطبيق» › «ساعدنا نحسّن التطبيق». Off means nothing more is counted or sent from that phone, and the
counts still waiting on the phone are deleted. It is on by default and can be turned on or off at any time.

## The line for the privacy policy

- **English:** "The app records which of its features you use and how often (for example, 'opened the pen 3 times on
  8 December'), linked to your account. It never records your words, notes, book contents, messages or pictures. Only
  the developer sees it, together with your account's email, activity totals, plan and purchases, to improve the app.
  It is kept for 400 days and deleted with your account. You can turn it off any time in Settings › About the app."
- **مصري:** «التطبيق بيسجّل إنت بتستخدم أنهي حاجات فيه وكام مرة (مثلًا: فتحت القلم ٣ مرات يوم ٨ ديسمبر)، مربوطة بحسابك.
  عمره ما بيسجّل كلامك ولا ملاحظاتك ولا محتوى كتبك ولا رسايلك ولا صورك. المطوّر بس هو اللي بيشوفها، مع إيميل حسابك
  وإجمالي نشاطك وخطتك ومشترياتك، عشان يحسّن التطبيق. بتتحفظ ٤٠٠ يوم وبتتمسح لما تمسح حسابك. تقدر تقفلها في أي وقت من
  الإعدادات ← عن التطبيق.»
- **فصحى:** «يسجّل التطبيق الخصائص التي تستخدمها وعدد مرات استخدامها (مثلًا: فتحتَ القلم ٣ مرات يوم ٨ ديسمبر)، مرتبطةً
  بحسابك. لا يسجّل أبدًا كلامك ولا ملاحظاتك ولا محتوى كتبك ولا رسائلك ولا صورك. لا يراها إلا المطوّر، مع بريد حسابك
  وإجمالي نشاطك وخطتك ومشترياتك، ليحسّن التطبيق. تُحفظ ٤٠٠ يوم وتُحذف بحذف حسابك. يمكنك إيقافها في أي وقت من
  الإعدادات ← عن التطبيق.»

## Google Play "Data safety"

Add this to what `docs/ANDROID.md` already lists:

| Question | Answer |
|---|---|
| Data type | App activity → **App interactions** |
| Collected? | **Yes** |
| Linked to the user? | **Yes** (stored with the account id) |
| Shared with third parties? | **No** (it stays in the app's own Supabase database; only the developer reads it) |
| Processed ephemerally? | No (kept 400 days) |
| Required or optional? | **Optional** (users can turn it off in Settings) |
| Purpose | **Analytics** only |
| Encrypted in transit? | Yes (HTTPS) |
| Can users ask for deletion? | Yes: deleting the account deletes its counts. |

The account's email is already declared under Personal info (it is how members sign in). Nothing new under Location
or Device IDs; no advertising ID; no third-party SDK. The form's wording changes; check the labels on the day.
