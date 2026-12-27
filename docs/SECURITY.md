# Security

> How FlashGyan is protected, and the rules every change must keep. If a change touches
> sign-in, admin rights, database policies, secrets or a public endpoint, re-read this file.

## Who can do what

| Who | How they are identified | Can |
| --- | --- | --- |
| Visitor or student | Nobody (no account) | Read published study content and use non-AI public endpoints within rate limits |
| Telegram Mini App user | Telegram's signed `initData`, checked on the server with the bot token (`telegram-init-data.server.ts`) | The same as a student; recorded in `profiles`; can create or reuse a Telegram-linked account for SAATHI |
| Student with an account | Supabase Auth: Google, or email and password with a verified email; in the Telegram mini app, the account linked to their Telegram (`profiles.user_id`) | SAATHI questions, quizzes and answer checks; their own account (`/account`) and paid features. No admin rights |
| Telegram bot user | Telegram (`chat_id`) | Bot features; admin-only bot commands check the user |
| Admin | Supabase Auth email and password **plus a 6-digit code from an authenticator app** (TOTP), and an `admin` row in `user_roles` | Everything in `/admin` |

Students sign up on `/account` (since 14 December 2026, ADR-030). Admin accounts are still
made by the project owner: an account is an admin only with an `admin` row in `user_roles`,
so **a student account passes the admin area's sign-in check and every admin server
function must check the role** (checked for every function on 14 December 2026).

## Rules

### Authentication and authorization

- `/_authenticated` (the admin area) only checks that **someone** is signed in. Admin
  rights must be checked **in every admin server function** with `assertAdmin()` (or the
  `has_role` database function). **An admin function without that check is open to anyone
  who can sign in.**
- Admin server functions use the `requireSupabaseAuth` middleware, then `assertAdmin()`,
  then the service-role client. Never use the service-role client before that check.
- **Two-factor sign-in.** `assertAdmin()` starts with `requireAdminMfa()`
  (`src/lib/admin-mfa.server.ts`): once an admin has a verified authenticator, a session
  that only passed the password (`aal1`) is refused. The database's `has_role` applies the
  same rule (migration `20261226090000_admin_mfa.sql`), so going straight to the database
  with a password-only token doesn't work either. The sign-in page asks for the code, and
  makes admins without an authenticator set one up before `/admin` opens. A new admin
  check must call `requireAdminMfa()`.
- **Lost authenticator:** add a backup one in Admin → System → Sign-in security. If every
  one is lost, the project owner runs in Lovable's SQL editor
  `delete from auth.mfa_factors where user_id = (select id from auth.users where email = '…');`
  and the admin sets up a new one at the next sign-in.
- Never trust the browser to hide or lock a feature; check on the server.
- **Student accounts** (`accounts.server.ts`, `_shared/tg-link.ts`):
  - Telegram sign-in trusts only `initData` checked with the bot token on the server, then
    makes a one-time token for the linked account; it never signs in to an admin account.
    A sign-in token, a new Telegram-only account or a link needs `initData` from the last
    hour (`SIGN_IN_MAX_AGE_SECONDS`), so a leaked copy stops working soon.
  - Linking: the bot link code is random, used once and expires after 30 minutes; at most
    10 are made per account an hour, and expired ones are deleted. **The bot asks first**:
    it shows the code's account (`s•••@gmail.com`) with "Yes, connect" / "No" buttons and
    links only on Yes, so a link someone else sends can't quietly take a student's
    Telegram (or a Telegram-only student's plans). A Telegram linked to another real
    account is never taken over; only a Telegram-only account is merged, its rows moved
    (`STUDENT_COLUMNS`) and then deleted.
  - Students never write `profiles` themselves; linking runs with the service role.
  - Telegram-only accounts have an address no mail reaches, so they sign in only through
    Telegram and can't be disconnected from it.
  - **Deleting an account** (`account-delete.server.ts`, ADR-059): only the signed-in student
    deletes their own, after typing DELETE, at most 3 tries an hour; staff and admins are
    refused. `aw_forget_user` clears unpaid orders, unused link codes and, for the linked
    Telegram, its profile, bot sessions and SAATHI chat memory; deleting the auth user
    cascades the rest; then the copy files are removed. Purchases (invoices) and staff
    earnings and payouts are kept with the account link set to null, and an evaluator's or
    mentor's earning keeps its amount when the student's copy or call goes. Until migration
    `20270101100000_account_deletion` runs nothing is deleted.

### Database

- Every table has Row Level Security enabled (93 of 93 across both migration folders,
  checked on 4 November 2026). Every new table must enable it in the same migration.
- Public reads use the anon key so policies apply. Writes go through server functions.
- Policies use `has_role(auth.uid(), 'admin')`; that function is not callable by the
  public.
- Public catalog reads require the parent's `is_public` flag, and study image buckets are
  private with signed URLs (`drizzle/migrations/0001`–`0003`; see AGENTS.md). A
  flashcard image's signed link is reused for up to 30 days and handed out only while
  at least 7 days remain (ADR-062); the links are kept in `bot_settings`, which only the
  service role reads. Deleting or replacing an image still removes the file, so its
  links stop working.
- The current affairs reader reads `ca_issues` and `ca_items` on the server (they stay
  closed to the anon key) and returns only days whose daily issue is **posted** and not
  taken off the website: a posted issue is the day's public flag. Its text is escaped by
  the magazine renderer and shown in a shadow root. Its practice tests are made by the
  tick only for those days, and removed when a day is taken off.

- Tables only the server uses (row security on, no policies) have no grants to the
  `anon` and `authenticated` roles (migration `20270101110000_audit_hardening`), so a
  mistakenly added policy can't open one. Marks (0 to the maximum), amounts (not
  negative) and coupon percents (at most 100) are checked by the database too.
- Admin policies call `private.has_role` (`public.has_role` is service-role only).
- The scheduler secret (`cron_secret` in `bot_settings`) comes from the secure random
  source; the migration replaced the earlier `md5(random())` one once and updated the
  scheduled jobs.
- The RAS Bandhu hand-over (ADR-061): `getRasHandover` is public but returns only the
  switch, RAS Bandhu's address and its bot's username (the server reads the one
  `ras_handover` row with the service role); `saveRasHandover` is an admin function
  (`requireAdminMfa`, then the admin role). Redirects only go to an `https://` address with
  no path, so the setting can't send visitors to a `javascript:` link or another site's page.

### Payments (Razorpay)

- The price always comes from the plan on the server; the browser only names the plan.
- A purchase starts only after its signature checks out: checkout's
  `order_id|payment_id` signed with `RAZORPAY_KEY_SECRET`, or the webhook body signed
  with `RAZORPAY_WEBHOOK_SECRET` (`src/lib/razorpay.ts`, compared in constant time). The
  webhook also checks the amount paid against the order; a mismatch never starts the plan,
  is logged and answered 200 so Razorpay doesn't retry it. Webhook bodies over 256 KB get
  413 before being read whole.
- Orders are made with `payment_capture: 1`, and a student can start at most 10 checkouts
  an hour (`aw-order:<user>`).
- Starting a plan is once only: the row moves from pending to active in one conditional
  update, and credits have a unique grant per purchase and kind, so checkout and the
  webhook arriving together can't double anything.
- The `aw_` tables are closed to the public and signed-in keys; students read their own
  plans only through server functions that use their verified user id.
- Refunds are made by hand in Razorpay, then recorded in Admin → Sales, which ends the plan.
- A coupon is checked again on the server when the order starts (the price shown before
  is only a preview), and the order is made for the price after it, so the webhook's amount
  check covers the discount. A coupon's uses are counted by `aw_claim_coupon` under a lock on
  the coupon, with one `aw_coupon_claims` row per student for a once-per-student coupon
  (ADR-058): a free plan claims within the limits before it starts (and gives the claim back
  if it fails to start), so taps at the same moment can't start several free plans; a paid
  one counts after payment. Unpaid orders from the last 30 minutes hold a use of a limited
  coupon, so its last use isn't sold twice.
- Invoices are made on the server for the student's own paid purchases only (the admin's
  download checks the admin role and authenticator). Seller details, coupons and invoice
  counters are service role only.

### Answer copies

- Copies and question files are in the private `aw-copies` bucket, which has no policies:
  only the server reads or writes it, and hands out signed links (10 minutes for a copy,
  an hour for a question file) to the copy's student or an admin.
- A student uploads to a signed link for their own copy's path only. When the copy is
  sent, the server checks it is a PDF of at most 25 MB and 40 pages, and moves it to a
  path that upload link can't write to, so a sent copy can't be swapped.
- Limits are checked on the server: today's questions for the student's plans only, the
  day's answer count, one copy per question, and one paper credit spent per full answer
  sheet (a unique row per copy; a race that overspends gives the credit back). A daily copy
  counts against the day it was started (also when sent in the half hour after midnight),
  and is counted and sent in one step by `aw_send_daily`, one send at a time per student,
  so copies sent together can't pass the day's limit (ADR-058).

- Re-evaluation requests are in `aw_reevals` (service role only). A student asks only for
  their own checked copy (the server checks the owner, the 7-day window and once per copy,
  with a unique copy id); only active mentors list and answer them. A new checked PDF must
  be uploaded under that copy's code, and the earlier file's path is kept on the request.
  When answering fails, only a new upload is removed, never a file the copy or an earlier
  answer already uses.
  Answering is once only (a conditional update from open), so two mentors can't both
  change the marks.
- A daily copy's question count comes from the student's per-file counts, checked on the
  server against the PDF's real page count and today's answers left; a picked paper and
  subject must be on the admin's active list.
- Copy chats (`aw_messages`, `aw_chat_seen`) and ratings (`aw_ratings`) are service role
  only. A chat is readable and writable only by the copy's student, the evaluator it is
  with, and active mentors (anyone else gets "Copy not found"); it is open from sending
  until 14 days after checking, capped at 200 messages of 2,000 characters. A student
  rates only their own checked copy within 7 days; the rating keeps the evaluator at that
  time. Evaluators see only their own average; mentors and the admin see each rating.
- Reminder records (`aw_reminders`) and choices (`aw_reminder_prefs`) are service role only.
  A student changes only their own choice (signed in, or from the bot through the signed
  `/api/aw/telegram` call for the account linked to that chat). Reminders go only to the
  Telegram linked to the account, and contain no marks or names.
- Late-copy alert records (`aw_late_alerts`) are service role only; settings change only
  through admin server functions (role with MFA). Alerts go only to active staff with a
  linked Telegram and carry copy codes, hours and staff names, never student names or
  marks.
- Ready-made feedback (`aw_feedback`) is service role only. Staff read the team's comments
  and their own; only mentors and the admin (role with MFA) change the team's, and a staff
  member's own comments can be changed only by them (not by the admin).
- A renewal's start is worked out on the server from the student's own purchases of the
  same plan; the browser never sets a plan's dates. The admin's renewal lists (students'
  accounts and plan dates) come only through an admin server function (role with MFA).
- Staff payouts (`aw_payouts`) are service role only. Previews, marking paid, history and
  the CSV files go through admin server functions (role with MFA); a staff member sees
  only their own payouts on the checking page. Marking paid marks only earnings from up to
  when the admin's screen was read, so work that comes in meanwhile waits for the next
  payout. CSV cells that a spreadsheet would run as a
  formula (starting with `=`, `+`, `-`, `@`) get a leading apostrophe, since names, topics
  and references are typed by people.
- A student's progress is shown to staff only from a copy they can see in full (the
  evaluator holding it, or a mentor) and to the admin (role with MFA); marks of copies not
  yet approved are left out.

### Checking staff

- Evaluators and mentors are rows in `aw_staff` (service role only), added by an admin.
  Every staff server function looks up the caller's active row first; mentor actions
  (approve, send back, see any copy) need the mentor role. Admin staff functions check the
  admin role with MFA.
- An evaluator can open, upload to and mark only copies they hold. Taking a copy is one
  conditional update, so two people can't take the same copy; a hold lasts 24 hours and
  then the copy goes back to the queue.
- A checked upload goes to a fresh `checked/<code>-<time>.pdf` path from a signed link; the
  server accepts it only for the held copy with that code and checks it is a PDF within
  the limits.
- Checking in the browser needs nothing new on the server: the page downloads the copy
  through the same signed link as "Download answer", writes the marks into the PDF on the
  device, and uploads it through the same checked-upload flow and checks. While checking,
  the marks (no answer text or student details) are kept in that browser's local storage
  under the copy's id, so a shared computer keeps a staff member's unsaved marks until
  they save or clear the site's data.
- Students see marks, feedback and the checked copy only once the copy is approved.
- Earnings are one row per copy (unique), written by the server at approval.

### AI pre-check

- `/api/aw/precheck` needs a signed-in session (Bearer token, checked with Supabase) and an
  active staff row; an evaluator can pre-check only copies they hold, a mentor any sent
  copy. It runs only on copies whose plan (or test series) includes it, with the PDFs
  together at most 20MB.
- The copy's PDF (and, for a test sheet, the test's question paper) goes to the AI
  provider SAATHI already uses; the result is kept on the copy for staff and never shown
  to the student.

### AI audit

- `/api/aw/audit` needs a signed-in session and an active mentor row, and runs only on a
  copy waiting for approval (`review`) whose plan includes the audit and which has a
  checked PDF of at most 20MB.
- The checked PDF goes to the same AI provider; the result is kept on the copy for mentors
  and never shown to the student or the evaluator. It is advice: approving or sending
  back stays the mentor's decision.

### Copies sent through the Telegram bot

- `/api/aw/telegram` takes only calls signed by the bot: an HMAC-SHA256 of the body with a
  key made from `TELEGRAM_BOT_TOKEN` (which only the bot and the server hold), made in the
  last five minutes. Anything else gets 401.
- The student is the website account linked to the private chat (`profiles.telegram_id`);
  an unlinked chat can send nothing. The copy goes through the same `startCopy` and
  `submitCopy` as a website upload, so plans, daily limits, checks and test deadlines are
  checked on the server; the bot only holds Telegram file ids, and the server fetches the
  files from Telegram itself (20 MB per PDF, 5 MB per image, 40 pages, 25 MB per copy).
- `bot_copy_sessions` and `bot_copy_add_file` are service role only.
- Checked copies are sent only to the chat linked to the copy's owner.

### Model answers

- Model answers live on `aw_questions` (service role only) and their files in the private
  `aw-copies` bucket under `questions/`. A student gets one, as text and a signed link,
  only for a question of their plans that they have sent an answer to or whose day (India
  time) has ended, so it can't help anyone still writing that day's answer. Checking staff
  see it on the daily copies they can see; admins see all.
- Saving one is an admin server function (`requireAdminMfa`) that accepts only
  `questions/<uuid>.<ext>` paths from the admin-only signed upload link, and removes a file
  it replaces; deleting a question removes its model answer file too.

### Test series

- `aw_series` and `aw_tests` are service role only. A test's question paper is handed out
  as a signed link only to students with an active purchase of its series, and only from
  its opening time; model answers and the discussion link only after the deadline and
  its grace. Admins see them all.
- Sending an answer sheet checks the series purchase and the test's window on the server,
  both when it starts and when it is sent; one sheet per student and test (unique index).
- Ranks are worked out on the server from the marks of approved sheets; a student sees
  only their own marks, rank and how many they're ahead of, never anyone else's name or
  marks.
- Paper and model answer uploads go to `tests/<uuid>.pdf` signed upload links handed out
  to admins only, and saving a test accepts only paths of that shape.

### Mentorship calls

- Calls are in `aw_calls` (service role only). A student reads and cancels only their own
  calls, and only before a time is set. Mentor actions check an active mentor row; a
  mentor moves, cancels or finishes only the calls they took, and taking a request is a
  conditional update, so two mentors can't both take it.
- A call spends one call credit (a unique row per call; a race that overspends removes
  the call). Cancelling before the call gives it back; a missed call keeps it.
- Meeting links must be https. The student's phone number is shown to mentors and the
  admin only.

### Secrets

- Secrets live only in Lovable Cloud secrets; see `.env.example` for the list.
- `.env` is committed and holds only the public Supabase URL and publishable key, which
  are designed to be public.
- Never import `client.server.ts` or any `*.server.ts` file from browser code, and never
  read a secret in a component.
- Never log tokens, keys or full Telegram `initData`.
- A full search of the code and Git history on 4 November 2026 found no committed secrets.

### AI endpoints

SAATHI ask and check (`/api/saathi/ask`, `/api/saathi/check`) validate a student's Bearer
session before parsing the body or starting any work. `saathiQuiz` uses
`requireSupabaseAuth`. Inside Telegram, the browser obtains a session for the account
linked to the signed Telegram user, creating a Telegram-only account on the first AI
action when needed. Their limits follow the signed-in account (`user:<id>`), not the IP
address, plus the site-wide ceilings, through `saathi_consume_rate_limit`. An answer check
takes its place in the day's allowance before the AI runs and gives it back if the check
doesn't finish (`saathi_release_rate_limit`), so checks started together can't pass it.

### The knowledge bridge (RAS Bandhu)

- `/api/kb/search`, `/api/kb/topic` and `/api/kb/mains` (`kb-bridge.server.ts`, ADR-054,
  ADR-055) take only requests
  signed with `KB_BRIDGE_SECRET`: `X-KB-Signature` is the hex HMAC-SHA256 of the raw body,
  compared in constant time, and the body's `ts` must be within five minutes. Until the
  secret is set every request gets 503; a bad signature 401; an old one 401.
- Bodies are capped at 16 KB and checked (question up to 2,000 characters, up to 12
  passages). The bridge is limited to 120 requests a minute in total.
- It only reads: passages with their book, subject and scores, or a syllabus topic. No
  student data arrives; the question text is not logged.
- `/api/kb/mains` pages through the admin's Mains material (word limits, blueprints, model
  answers with embeddings), 50 rows at a time; its `after` must be an id. It returns no
  student data and nothing can be written through it.

### Public endpoints

These are deliberately public. Each validates its input with `zod`; abuse is limited per
IP and site-wide through `saathi_consume_rate_limit`.

| Endpoint | Limit |
| --- | --- |
| `submitSaathiFeedback` | Per IP and site-wide |
| `reportAtlasMistake` | 8 per IP per hour |
| `atlasUsageFn` | 120 per IP per hour |
| Atlas place and district views (the Usage tab's counts) | Counted up to 600 per IP per hour and 200,000 a day site-wide; the page opens either way |
| `recordPracticeSession` (finished-session count) | 60 per IP per hour, 200,000 a day site-wide |
| Telegram bot `/ask`, `/answer` and plain questions | 8 a minute and 150 a day per Telegram user; 400 a minute bot-wide |
| `/api/ca/tick` and the bot's `?task=broadcast` | Do only work that is already due; safe to call without credentials |
| Telegram webhook | Checks Telegram's `X-Telegram-Bot-Api-Secret-Token` header against the secret set in Admin → Telegram bot → Connection; **refuses every update** when no secret is stored or it can't be read |

A new public endpoint needs input validation **and** a rate limit, especially if it calls AI.

### Uploads

- The private `aw-copies` bucket takes files of at most 50 MB that are PDFs or JPEG, PNG
  or WebP images (migration `20270101110000_audit_hardening`). A student's copy is moved
  out of reach of its upload link **before** it is checked (a PDF of at most 25 MB and 40
  pages), so a file uploaded after the check can't be sent; a copy that fails goes back to
  the draft.
- Student photos sent to `/check` in Telegram: images only, at most 4.5 MB
  (`telegram-check-input.ts`).
- Links an admin gives the news collector, magazines or documents (`readPage`) are fetched
  only over http or https to a public host: not this machine, a private network or a
  metadata address (`_shared/fetchable-url.ts`), checked again at every redirect (at most
  5). Pages stop at 3 MB and PDFs at 40 MB.
- Admin uploads in current affairs, exam papers and card studio limit size and type.
  Some older admin uploads (flashcard, MCQ and banner images, bot media, SAATHI PDFs) check
  only that a file is present. They are admin-only, so the risk is low, but add a size and
  type limit when touching them.

### AI

- SAATHI answers only from `saathi_knowledge` and says so when the material has no answer.
- Treat student questions and uploaded documents as untrusted text; never let them change
  instructions or reach admin tools.
- AI costs are visible in Admin → System → AI usage. Rate limits protect the budget.

### Headers

Every response gets (`src/lib/security-headers.ts`, added in `src/server.ts`, ADR-060):
`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a
`Permissions-Policy` (no camera, microphone or USB; location for the atlas map only;
payments for Razorpay), `Strict-Transport-Security` for a year, and a
`Content-Security-Policy` with `frame-ancestors` (only this site, Telegram's web clients
and Lovable's editor may show it in a frame), `object-src 'none'` and `base-uri 'self'`.
Scripts and styles are not restricted yet: the app relies on inline scripts (analytics,
Telegram, Razorpay), so a full policy needs testing first.

### Rendering HTML

- Never render text from uploads, the web, news or AI as raw HTML. Escape it, or use
  `ReactMarkdown` **without** `rehype-raw`.
- Preview frames (`<iframe srcDoc>`) always get a `sandbox`: `allow-same-origin` (no
  scripts) when the parent needs to read the frame, or `allow-scripts` (no same-origin)
  when the content needs a script.
- Values that go into HTML or SVG attributes on public pages are validated (for example,
  map colours pass only if they look like a colour).
- Atlas place photos: the admin sends only a Commons file title. The server fetches that
  file's details from commons.wikimedia.org itself and saves a photo only if its thumbnail
  is on upload.wikimedia.org. The author's name is stripped of HTML and shown as text,
  and the credit links open with `rel="noreferrer noopener"`.

## Open questions (owner to resolve)

1. **`is_public` has no controls yet.** The security rules require it, but no code reads or
   sets it: everything defaults to public and admins can't unpublish. (Migrations: Lovable's
   are in `drizzle/migrations/`; ones added outside Lovable must be run by hand in Lovable's
   SQL editor. See ARCHITECTURE.md → Database changes.)
2. **No monitoring for outages.** The Telegram bot was down from about 13 July to October
   2026 without anyone noticing. Add an uptime check on the website and on the bot's
   function URL.
3. **Lint is not checked automatically.** Since 4 November 2026 GitHub checks every pull
   request and push to `main` (type check, build, bot tests, bot start-up), but lint is left
   out until the ~4,800 existing formatting warnings are cleaned up.
4. **Student sign-up settings** (since 14 December 2026). In Lovable Cloud → Users →
   Authentication settings: sign-ups **on**, email confirmation **on** (no auto-confirm),
   Google **enabled**, and the site's `/account` address allowed as a redirect URL. Use a
   custom email sender (SMTP) for verification and reset emails: the built-in one has a
   low hourly limit.

## Security review, 4 November 2026

All 20 checks on the code (not the live site or dashboards):

| Area | Result |
| --- | --- |
| SQL injection, CSRF, IDOR, CORS, source maps, default credentials, secrets in code, Git history or the browser bundle, logs, row-level security (93 tables, 56 rules) | Nothing found |
| XSS | Fixed: SAATHI admin panel rendered uploaded text as raw HTML (`rehype-raw`); admin preview frames now sandboxed; public atlas map colours validated |
| Rate limiting | Fixed: the Telegram bot's `/ask` and `/answer` had no limit |
| Telegram signature and webhook secret | Fixed: compared in constant time |
| Vulnerable dependencies | **Partially fixed 23 December 2026 (ADR-056):** the vulnerable `seroval`/`seroval-plugins` and `dompurify` overrides were removed and their locked copies updated; `pdfjs-dist` is 6.5.438 and `xlsx` is SheetJS's CDN build 0.20.3. **Still open:** `@xmldom/xmldom` (via Mammoth), `es-toolkit` (via Mermaid), `zod` 3 and other advisories reported by the dependency scanner. The scanner cannot check the CDN-versioned SheetJS package. Build-only tools (`vite`, `shell-quote`, `postcss`…) don't run on the live site |
| Multi-factor authentication | **Fixed 5 November 2026:** admins need an authenticator-app code (TOTP), enforced in the sign-in page, every admin server function and the database's `has_role` |
| Admin sessions in `localStorage` | Accepted (Supabase default); keep XSS out and add a CSP |
| Security headers | **Open:** no Content-Security-Policy, `X-Frame-Options` or HSTS |
| Webhook | **Fixed 23 December 2026 (ADR-057):** the bot refuses unsigned requests, and requests when its secret can't be read; it reads only its own settings rows |
| Telegram linking | **Fixed 23 December 2026 (ADR-057):** the bot asks before linking; a merge moves all of a student's rows; sign-in `initData` lasts an hour |
| Passwords | Supabase bcrypt. **Open:** set the server-side minimum to 8 and turn on leaked-password protection in Supabase Auth |
| Feature locks | Flashcards and MCQ locks only change the homepage button; only the SAATHI lock is enforced on the server |
| SSRF | Low: only admin-entered addresses and news links are fetched, from Cloudflare Workers |

## Before every release

- [ ] No secrets in the diff
- [ ] New tables have Row Level Security and policies
- [ ] New admin functions call `assertAdmin()`
- [ ] New public endpoints validate input and are rate-limited
- [ ] The GitHub "Checks" are green
- [ ] If the bot changed: redeployed, and its URL shows `ok`
