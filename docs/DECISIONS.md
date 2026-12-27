# Decisions

> Lasting technical decisions and why they were made, so they aren't undone by accident.
> To change one, add a new entry that replaces it; don't edit history.
>
> Entries 001–012 were written on 4 November 2026 from the code and Git history. Reasons
> marked *(inferred)* were not written down at the time; the owner should confirm them.

## ADR-001: Build with Lovable on TanStack Start, Supabase and Cloudflare

**Decision:** Lovable builds and hosts the site; the app is TanStack Start (React,
TypeScript, Tailwind); data, auth and files are in Supabase through Lovable Cloud.
**Reason** *(inferred)*: fast building without running servers; one place for database,
auth, storage and edge functions; server-side rendering for SEO and link previews.
**Consequence:** GitHub `main` syncs to Lovable. Never rewrite pushed history (AGENTS.md).

## ADR-002: Students have no accounts

**Decision:** Students use the website without signing in; progress stays on their device.
Only admins sign in, and there is no sign-up page.
**Reason** *(inferred)*: no friction for students; accounts and paid features belong to the
Android app; less personal data to protect.

## ADR-003: All data access goes through server functions

**Decision:** The browser never writes to the database directly. Public reads use the
anon key (so Row Level Security applies); admin work checks `assertAdmin()` and then uses
the service-role client.
**Reason:** one place to validate input and check permissions; secrets stay on the server.

## ADR-004: SAATHI answers only from FlashGyan's own material

**Decision:** SAATHI searches `saathi_knowledge` with hybrid search (embeddings plus
keywords) and answers only from what it finds, with sources. When nothing fits, it says so
and the question is logged as a knowledge gap.
**Reason** *(inferred)*: exam answers must be accurate and traceable; gaps show the team
what to add.

## ADR-005: Claude for AI text, Gemini for embeddings (October 2026)

**Decision:** All AI text goes through `saathiComplete` in `_shared/saathi-core.ts` to
Claude (`claude-sonnet-5`) with the project's Anthropic key. Embeddings use Google
`gemini-embedding-001` (1536 dimensions) directly with the project's Gemini key. Both
replaced calls through the Lovable AI gateway.
**Reason:** the git history mentions clearer errors from each service and a fallback for
search. Keeping the same embedding model and size avoided re-indexing.
**Consequence:** changing the embedding model means re-embedding all of `saathi_knowledge`.

## ADR-006: Prompt caching and AI cost tracking (30 October 2026)

**Decision:** A prompt's first system message is fixed (no dates, ids or per-call notes),
so Claude's prompt cache applies. Every call records its tokens in `ai_usage`, shown in
Admin → AI usage.
**Reason:** AI is the main running cost; cached instructions cost about a tenth.

## ADR-007: One edge function runs the whole Telegram bot

**Decision:** `telegram-demo-bot` handles every Telegram update and scheduled bot task.
Shared logic lives in `supabase/functions/_shared` and is also used by the website.
**Reason** *(inferred)*: one webhook and one deployment; the bot and site give the same
answers.
**Consequence:** a single startup error takes the whole bot down. The duplicate
`QUIZ_LIMIT` declaration did exactly that from about 13 July to October 2026. Check the
function URL shows `ok` after every deploy.

## ADR-008: The bot replies at once and does slow AI work in the background (14 October 2026)

**Decision:** Slow AI replies (Mains answers and `/check` marking) are acknowledged
immediately and finished as bounded `EdgeRuntime.waitUntil` jobs. Aborted jobs don't send
late messages.
**Reason:** slow AI calls held the webhook open, and Telegram retries a webhook that doesn't
answer in time, which risked late duplicate replies.

## ADR-009: The Telegram webhook requires a secret token (14 October 2026)

**Decision:** Admin → Telegram bot → Connection registers the webhook with a secret, and
the bot rejects requests without Telegram's secret header.
**Reason:** the function URL is public; without the secret anyone could pretend to be
Telegram.
**Consequence:** until a secret is set in that panel, the bot accepts every request. Make
sure the panel shows the webhook as secured.

## ADR-010: Scheduled work uses `pg_cron` calling safe "tick" endpoints (14 October 2026)

**Decision:** `pg_cron` calls `/api/ca/tick` and the bot's `?task=broadcast` every minute
(the tick ran every 5 minutes from 12 to 13 November 2026; ADR-022 has how quiet minutes
are kept cheap instead).
Each call does only work that is already due, so it needs no credentials.
**Reason:** works without a separate job server, and runs even when no admin has the page
open.
**Consequence:** the schedules are set up by running SQL shown in the admin panels. They
are not in the migrations, so remember them if the database is ever rebuilt.

## ADR-011: Public AI endpoints are rate-limited per IP and site-wide (13 October 2026)

**Decision:** SAATHI, answer checking, quizzes, feedback and atlas reports go through
`saathi_consume_rate_limit`.
**Reason:** these are public and cost money per call.

## ADR-012: The website promotes the Android app through one module (12 October 2026)

**Decision:** Every Play Store link goes through `src/lib/app-promo.ts`, tagged with where
it was shown, and download prompts show at most once a day and never on iPhones.
**Reason:** measure which placements bring installs; open the Play Store correctly inside
Telegram; avoid annoying students.

## ADR-013: Count finished practice sessions on the server, anonymously (4 November 2026)

**Decision:** The north-star number (practice sessions finished each day) is counted in
`practice_sessions_daily` by day and kind, through a public, rate-limited server function
called when a session reaches its summary or result page. Each browser tab counts a session
once, so reloading doesn't add to it. No student is identified.
**Reason:** sessions run entirely in the browser, so nothing recorded them, and Google
Analytics is optional and off. A server count works without analytics or cookies.
**Consequence:** someone scripting the endpoint could add up to 60 sessions an hour from
one address; treat sudden spikes with care.

## ADR-014: Admins sign in with an authenticator-app code (5 November 2026)

**Decision:** Admin sign-in needs the password and a TOTP code from an authenticator app.
Admins without one must set one up before `/admin` opens. Once an account has a verified
authenticator, password-only sessions (`aal1`) are refused by every admin server function
(`requireAdminMfa()` in `assertAdmin()`) and by the database's `has_role`.
**Reason:** an admin can change everything, and a leaked password alone was enough. Admin
sessions live in `localStorage`, so a stolen session is also short-lived without the code.
**Consequence:** the rule follows Supabase's recommendation (required once an authenticator
exists) so that a project with two-factor switched off doesn't lock the admin out; the
sign-in page explains how to switch it on. Losing every authenticator needs one SQL line
(see SECURITY.md); a backup authenticator avoids that.

## ADR-015: Subject notes are imported as two aligned files, with approximate pins (6 November 2026)

**Decision:** A subject's notes are imported from the English and the Hindi markdown files
together, paired line by line, and refused if any line differs in shape. Places in the
notes, which carry no positions, are pinned at their village or town from the surveyed
place list (only within their own district) and marked approximate. When the list doesn't
have them, they are held at the district headquarters, hidden from students until placed.
**Reason:** the Hindi is the editor's own, not machine translation, and pairing by line
needs no AI. Approximate pins put the places on the map at once while keeping every one on
the position checks list to correct.
**Consequence:** the extraction project must keep the Hindi file's lines exactly parallel
to the English one. An approximate pin can be a nearby look-alike village, so its note
says where it was pinned.

## ADR-016: Atlas link fixes are remembered as settings and replayed on every import (5 November 2026)

**Decision:** When the editor merges duplicate places, or unlinks a fact from a place it
isn't about, the change is made in the tables and also recorded in `bot_settings`
(`atlas_place_merged`: dropped place → kept place; `atlas_unlinked`: fact key → place keys;
`atlas_place_apart`: pairs that only look alike). Both importers (the master map and a
subject's notes) pass every fact's links through these before saving, and a merged place
from the notes joins the kept one instead of coming back. A merged place is hidden, not
deleted, with "Merged into …" above its own note.
**Reason:** the files are imported again whenever they're corrected, and the importer
would otherwise restore every link the editor removed. Settings need no migration, and
the lists stay small.
**Consequence:** to undo a merge, show the hidden place again and remove its line from
`atlas_place_merged`. The Proofread tab follows the same rule: tags it adds are kept in
`atlas_linked` (fact key → entities), tags it removes in `atlas_unlinked`, and facts it
deletes in `atlas_fact_deleted` (their keys), so neither importer brings them back; a
place made while proofreading is pinned at its district's centre with the approximate
note, so it appears in the position checks. The AI pre-check of "to check" facts only writes a line into the
fact's note ("AI pre-check: …"); deciding stays with the editor.

## ADR-017: Place photos come from Wikimedia Commons, free licences only, shown with credit (5 November 2026)

**Decision:** The editor chooses each place's photo from Wikimedia Commons in the atlas's
Photos tab. Only public-domain, CC0, CC BY and CC BY-SA files are offered (no NC or ND
licences, no restricted files, only JPEG, PNG or WebP). The server reads the chosen file's
details from Commons again and saves them in `bot_settings` (`atlas_photos`). Students see
Commons' thumbnail with the author, the licence (linked) and a link to the file.
**Reason:** a photo makes a place memorable, Commons has free photos of most of Rajasthan's
sites, and its licences allow reuse with attribution. Linking the thumbnail costs no
storage. Reading the details back from Commons means the credit is always Commons' own.
**Consequence:** if a file is deleted or renamed on Commons, its photo stops loading and
the card hides it. The editor chooses another from the Photos tab.

## ADR-018: Words in the News cards use exam-style sentences and post to several channels by language (6 November 2026)

**Decision:** The AI writing a Words in the News card also writes its example sentence: one
general, timeless sentence in the way RPSC, RSSB and SSC papers use the word, with no
names, places, organisations, dates or numbers from the news, and its Hindi. The card
labels it "Exam-style sentence" with a small "Spotted in <paper>" line. The paper's own
line is still offered in the card editor ("Use the paper's line instead"), and a card
whose AI gave no sentence keeps the paper's line as before. Settings hold a list of
Telegram channels, each with its languages (English, Hindi or both), its own caption
template if wanted, and an on/off switch; one posting time serves them all. Each channel
gets an album (or two, English then Hindi, when it takes more than 10 cards) of only its
languages' cards, with its own caption, and the weekly PDF is made once per language set
and sent to each channel. With one channel the card footer shows its link; with several,
a neutral "FlashGyan app". From 13 November 2026 each language numbers its own cards ("Word 1 of 3",
"शब्द 1 / 2"); cards made before keep the day-wide count they were made with. From 22
November 2026 English and Hindi cards can each have their own design: Settings hold
`design` (English) and `design_hi` (read as the English one when missing), and a day keeps
both in its one `design` field as `english|hindi` (a single name when they match, as every
older day has), so no migration; changing one language's design for a day remakes only
that language's images.
**Reason:** a line copied from the news teaches the news, not how the word appears in an
exam, and goes stale. Separate Hindi and English channels let each audience get only the
words it reads.
**Consequence:** no migration. The channels live in the `ig_settings` value (the old single
`channel` is read as one channel taking both languages, and kept equal to the first one
for older code). Each day's per-channel captions and results are kept in `bot_settings`
under `ig_posts:<day>`, and each week's in its `ig_week:<date>` mark, so trying a failed
post again sends only to the channels that failed. The settings page saves the daily and
weekly Play Store links (`daily_app_link`, `weekly_app_link`) through `app-promo.ts`,
because the server can't import it.

## ADR-019: Words in the News images are made as cards are checked, and posting runs without the page (6 November 2026)

**Decision:** Ticking a card "Checked" shows at once and is saved behind any edit still
saving; "Check & next" (Alt+C) ticks it and opens the next unchecked card. A checked
card's image is made in the background while the rest are checked: by the open page,
or by the minute tick when it is closed. An image is kept only if its card wasn't
changed while it was made, and an edit unticks the card and drops its image. After
approving, the editor can close the tab: the minute tick makes the images left, a
few at once, and posts when due, in the same tick if it is already due. Words in the
News runs first in the tick. The admin chat gets a Telegram message when the cards are
posted and each time posting fails. Changing the footer (the channels) or the
watermark in Settings makes the images of days not yet posted again.
**Reason:** waiting for each tick to save, and for every image after approving, made
reviewing slow and kept the editor on the page until the album was posted.
**Consequence:** a card edited after checking is made twice (a little more Cloudflare
use). Approving no longer remakes images; the settings change above does that instead.

## ADR-020: Background AI jobs nobody waits on go through Message Batches, with a model and effort per job (7 November 2026)

**Decision:** `saathiComplete` takes per-call options (model, effort, length limit) and
reports each call's tokens; left out, a call runs as before. `saathi-core.ts` can also send
calls as one Anthropic Message Batch (half price on every token, replies within 24 hours,
most within an hour) and read the replies; each reply is recorded on the AI usage page as
a call of `<model>:batch`, priced at half. The atlas Hindi translation is the first job
moved: it sends up to 60 chunks (about 600 facts) as one batch, the minute tick collects
the replies while the rest of the atlas work goes on, and a batch whose calls all fail
counts towards the existing three-tries stop. The Overview tab sets the translation's model
(Claude Sonnet 5 or Claude Haiku 5.5) and effort (kept in `bot_settings`, `ai_jobs`),
switches batches off (a chunk a minute, full price) and runs a side-by-side test: up to 10
facts with Hindi a person wrote or checked are translated again with each choice, shown
beside that Hindi with what each cost and what 1,000 facts would cost as a batch.
**Reason:** from 15 October to 6 November 2026, output tokens were 79% of the Claude bill
and the atlas translation alone was 85% of what the AI usage page recorded, all of it
background work nobody waited for. The same models through a batch cost half; a cheaper
model or lower effort is a quality trade the admin decides from the test.
**Consequence:** no migration. Students and editors wait on nothing new: SAATHI, the
Telegram bot and the editors call the API as before. Translated Hindi now arrives in
batches rather than a chunk a minute. Other background jobs (exam-paper reading, card
studio checks) can move to batches the same way.

## ADR-021: Card studio server jobs and the exam upload queue use Message Batches, with the step run twice (7 November 2026)

**Decision:** An existing AI step (check these cards, fill these explanations, read this
page) takes an optional way of calling the AI (`src/lib/ai-batch.server.ts`). To batch it,
the step runs once with `captureCall`, which catches the request it would send so it goes
into a Message Batch, and once more after the batch has ended, with `replayReply`, which
hands back the batch's reply. The reply is used only if the request's last user message
(the cards or page it is about) is unchanged; otherwise the step throws `StaleReply` and
those cards go in the next batch. Card studio server jobs send 25 parts (500 cards to check,
or 250 to fill) as one batch. The exam upload queue sends an objective paper's next 30
pages; written (Mains) papers are still read page by page, because each page carries on
from the one before. While a batch is out, the job or paper is left alone for a few
minutes so other work goes on. Admin → AI usage has a switch for each (on by default).
**Reason:** these jobs run with nobody waiting, and a batch costs half on every token. Running
the step twice keeps each job's own request-building and saving code as the only copy, so
batched and direct runs can't drift apart.
**Consequence:** no migration. Results arrive within hours instead of minutes; the switch
turns batching off for a job when results are needed sooner. Pending batches are kept in
`bot_settings` (`flash_job_batch:<job>`, `exam_queue_batch:<item>`); stopping a job,
removing a queued paper or trying it again drops its batch.

## ADR-022: The tick runs every minute, but quiet minutes do only the parts with work (13 November 2026)

**Decision:** The schedule calls `/api/ca/tick` every minute. Every fifth minute (by the
clock) is a full tick: every part runs, as before. In the minutes between, the tick first asks
a few cheap questions in parallel: a Telegram "Approve" waiting, a news collection running, a
Words in the News or GK day writing, making images or due to post, a card studio job or exam
paper queued (not held by another tick), a clipped newspaper in progress. It runs only those
parts, plus the parts without a question of their own (past-date collection, custom
magazines, official documents, scheme register, atlas) that did something on the last tick
(kept in `bot_settings`, `tick_busy`). A question that fails counts as "busy". Timed work
with no question (the evening collection starting, the weekly report, the atlas daily poll)
runs on full ticks. Rules in `src/lib/tick-gate.ts`, reads in `tick-gate.server.ts`.
**Reason:** running the tick every 5 minutes (12 November) cut its cost but made every
background job about five times slower with the page closed (a collection does 15 seconds of
work per tick) and let posts run up to 5 minutes late. A quiet minute now costs 8 small reads
instead of about 30, and work in progress moves every minute.
**Consequence:** nothing runs later than it would have on the 5-minute schedule; anything in
progress runs every minute. Work that starts without a question (a custom magazine just
created, the atlas jobs) can wait up to 5 minutes for its first step. The owner re-runs the
schedule SQL shown in Admin → Current affairs → Websites to watch (it now says every minute).


## ADR-023: Card studio AI writes onto the card as it is now, and a job step holds its job (25 November 2026)

**Decision:** The AI fill and check read the cards, wait for the AI, then read them again
before saving. A column the editor changed meanwhile keeps the editor's text
(`mergeFilled`); a card whose text changed is left for the next check, and a note or mark
set meanwhile stays. "Apply AI fixes" (one card or many) applies a fix only while its field
still reads as the AI saw it (`fixFits`). A server job step claims its job for 10 minutes
(longer than a step takes) and saves its progress only while that claim is still its own,
so two ticks never run one job. A batch that can't be read counts as a failed step (three
stop the job with the reason), stopping a job cancels its batch, and a batch made after
the job was stopped is cancelled. A forced re-check marks its cards unread before the job
exists. One open job of each kind per topic is kept by a unique index. The fill and check
prompts keep their first system message the same for a deck (the examples, house
spellings, dictionary lines and hints go in a second one), so prompt caching hits.
Replacing a sheet checks the new one before the old one is deleted.
**Reason:** an AI call takes seconds to minutes, and the editor keeps working meanwhile;
writing from the copy read before the call silently undid their edits.
**Consequence:** migration `20261227090000_flash_jobs_one_open.sql` (safe to re-run; it stops
any duplicate open jobs first). Until it runs, the code's own check still refuses a second
job, only not under a double click. A tick that dies mid-step leaves its job for up to 10
minutes before another takes it.

## ADR-024: Daily magazine work is claimed, guarded and recoverable (26 November 2026)

**Decision:**
- **Posting:** an issue left "posting" for 10 minutes (the bot stopped mid-post) is taken
  again by `ca_claim_due_issue`, sending only the editions whose message id isn't saved yet;
  the page offers "Post again" or "Cancel" for it.
- **Approving:** each approval's PDFs go in a folder of their own (`daily/v<time>/…`, file
  names unchanged for the channel), and the issue is saved only if it wasn't posted
  meanwhile; the last approval's files are then removed.
- **Corrections:** a correction is claimed while pending before it is applied, so its
  channel note goes once.
- **Writing:** the story writer saves only if the story is unchanged since it read it; new
  facts merged meanwhile leave it to be written again on the next tick. Steps after the
  save (versions, corrections, "Asked before", history) only log their failures.
- **Reading sources:** an AI reply that can't be read marks the source as failed instead
  of dropping that part.
- **Collecting news:** a run is claimed for 10 minutes and released only by its own tick.
  LlamaParse calls time out, and a PDF still unparsed after 20 minutes gives up even when
  asking keeps failing. A failed read stops the step instead of ending the run.
- **Merging stories:** pending corrections follow their facts by text when stories merge.
- **Editor:** the story editor saves one change at a time on the latest content.

**Reason:** these paths could post twice, post a stale PDF, leave an issue stuck with no way
out, or silently undo facts and edits.
**Consequence:** migration `20261228090000_ca_issue_stale_posting.sql` (safe to re-run).
Until it runs, a stuck issue is recovered by hand with "Post again" or "Cancel" on the
page.

## ADR-025: The daily issue goes to the channel as story cards for phones, A4 linked for printing (26 November 2026)

**Decision:** Students read the daily issue on their phones. The A4 page shrinks to about
5pt text on a phone screen, so they had to zoom on every line or print it.

The channel now gets a phone edition made from the same stories and the same HTML:
- **Page:** a 105 × 187 mm page (a phone screen's shape), one column, 12pt body text and
  darker greys.
- **Cards:** each story is a card on a page of its own, as tall as the story needs and never
  shorter than a screen, so text is never shrunk to fit. Its section (Rajasthan, National…)
  and its number ("1 / 5") are in small letters at the top of the card.
- **Cover and contents:** the phone edition has its own poster cover
  (`phoneCoverHtml`, from 29 November 2026): both logos on white at the top; one colour
  card with the tagline (each sentence on its own line), the title, the date and
  weekday, and the edition; the Telegram join bar at the bottom. It has no story list
  and no counts. Before that, the cover kept the title, date and counts. A contents page
  after it lists every story (section, number and headline) and the pages after the
  stories, each a link, and "↑" on each card links back to it. A Side Band or Top Story
  First cover is printed as Classic in the phone edition, because it doesn't fit a narrow
  page; the A4 issue keeps its design.
- **Visuals:** they print in one column with their words at reading size (flow charts run
  top to bottom, tables at 10.5pt).
- **Revising from a card:**
  - exam facts (amounts, numbers with their units, dates) are bold, marked by the phone
    script with no AI;
  - each section has its own colour on its cards' top edge, label and number;
  - the story's one-liner and its MCQ are not repeated on the card (they read as the
    same facts again); the MCQs stay on the practice page;
  - the source line moves to the bottom of the card, small.
- **Space:** the cards use small page margins (4 mm top, 3 mm sides, 8 mm bottom for the
  footer and the Telegram link). The Exam Angle box is left out on cards (it took a box on
  every story); the A4 issue keeps it.
- **Caption:** it links the A4 issue ("Printable A4 PDF"), stored beside the cards PDF as
  `…-A4.pdf`.
- **Setting:** Magazine settings → Channel has "Daily issue posted as" (story cards, or A4
  only). Monthly and custom magazines stay A4.

**How:** `renderMagazine({ edition: "phone" })` adds the phone styles and a short script.
The script sizes each card's page (a CSS named page per story, measured once the fonts
have loaded); Chrome prints pages of different sizes in one PDF.

**Reason:** a card per story reads like a feed, with no zooming, and printing stays one
tap away.

**Consequence:** no migration. Approving makes four PDFs instead of two (cards and A4,
in each language), so it takes about twice as long.

## ADR-026: A current affairs web reader for posted days, opened in the Telegram mini app, with MCQ practice (26 November 2026)

**Decision:**
- **Pages:** `/current-affairs` lists the days and `/current-affairs/<date>` shows one.
- **Which days:** a day is shown once its daily issue is posted to the channel, old days
  included. The editor can take a day off the website from the daily page ("On the
  website"), stored in `bot_settings` `ca_reader_hidden`.
- **Stories:** they are the magazine's own HTML (`renderMagazine({ edition: "web" })`),
  shown in a shadow root so its styles stay apart from the site's. The page adds a
  हिंदी/English switch, text size, dark pages and section tabs, remembered per device.
  Exam facts are bold, and each section has its colour. The Exam Angle box is left out,
  as on the phone PDF.
- **Practice:** each shown day gets one MCQ practice test per language, made from its
  stories' MCQs by the full tick, a few days at a time, so old days fill in. The ids are
  in `bot_settings` `ca_reader_practice`. The tests have the subject "Current Affairs",
  are left out of `/mcq-practice`'s list, and open from the day's "Practise today's MCQs"
  button in the existing practice screen.
- **Telegram:** the daily caption links the day: "📱 ऐप में पढ़ें और MCQ हल करें". With
  Magazine settings' "Telegram mini app link" set, the link is
  `https://t.me/<bot>/<app>?startapp=ca_<date>`. The app reads the start parameter once
  and opens the day; `_<n>` opens story n. Without that link, it is the website's page.
- **Homepage:** a Current Affairs card, hidden with `home_settings.hide_current_affairs`.

**Reason:** students read on their phones inside Telegram. A page they can open there,
switch language on, and practise from does what a PDF can't.

**Consequence:** migration `20261229090000_home_current_affairs.sql` adds the homepage
column (safe to re-run; the card shows until it runs). A day's page is cached on the
server for 5 minutes. The sitemap lists `/current-affairs` and every public day while the
card is shown (scheduled days never).

## ADR-027: The magazine's AI steps as an editorial team with notebooks, reviewed weekly (26 November 2026)

**Decision:** Each AI step of the daily magazine is a team member with a notebook of
lessons learnt from the editor. The first two members are:
- **Editor-in-chief:** picks stories. Its notebook is the picking rules.
- **Writer:** writes the bilingual stories. Its notebook is the house style.

How it works:
- **Weekly review:** every Sunday, with the weekly report, each member suggests new lessons
  from the week's changes (the stories you dropped, kept or moved, and your edits).
- **Your OK first:** nothing enters a notebook until the editor keeps it. Every change to a
  notebook keeps the version before it (`bot_settings` `ca_team_history:<member>`, the last
  20), so it can be undone.
- **Scorecard:** week by week, it shows how often the editor left the member's work as it
  was. For the Editor-in-chief, that's stories whose pick, importance and section stayed as
  the AI chose (`ai_pick`). For the Writer, that's written stories without an editor's
  edit (`ca_item_versions` reason `edit`).
- **Where:** all of this is on Current affairs → Editorial team.

**Reason:** the steps already learnt separately. One place with evidence, undo and a
measure of agreement shows whether the lessons help. Members stay steps of the existing
pipeline, not free-running agents: cheaper and predictable.

**Consequence:** no migration. No member acts on its own; autonomy can be considered
once a scorecard stays high.

Added on 26 November 2026, two more members, each with a notebook of lessons (up to 15)
in `bot_settings` `ca_team_notebook:<member>`. A notebook goes into its member's prompt as
a message after the fixed instructions, so the prompt cache still works:
- **Proofreader:** the house style and Hindi–English checks. It learns from the notes the
  editor waves through as fine (false alarms) and the ones fixed. Its scorecard is the
  notes acted on.
- **Updater:** the corrections check. It learns from the corrections the editor approves
  and rejects. Its scorecard is the corrections approved.

Their lessons are suggested with the Sunday report (or on request) from the last 4 weeks'
decisions, at least 4 needed, and wait for the editor. The editor can also write or
remove lessons by hand.

## ADR-028: Each fact once in a story: the writer told so, repeats found and fixed on request (26 November 2026)

**Decision:**
- **The writer's rule:** every fact, figure, name and date appears in one place only in
  the story. The summary explains and leaves the figures to the points and visuals; only
  the main figure the headline names may also appear in it. Static Context adds nothing
  the points say. The writer checks its draft for repeats before replying. This lives in
  the first system message, so the prompt cache is unchanged.
- **The check:** `findRepeats` (`ca-repeats.ts`, pure, no AI) finds the same figure or
  date, or the same sentence, printed in two parts of a story. Figures match however
  they're written (Devanagari digits, commas, "per cent" or "%"). Small counts and bare
  years don't count, points a visual covers aren't printed, and the headline isn't checked.
- **In the story editor:** the repeats show as a note with **"Remove the repeat"**, which
  rewrites only the repeating prose (summary, Static Context or Fact Bite lines) in both
  languages, as an edit whose earlier version stays in History. A point repeating a visual
  is fixed by covering the point with the visual.
- **The day's checklist:** shows "N stories print a fact twice" as a note, which doesn't
  block approving.

**Reason:** students revise from a story; the same figure two or three times wastes space
and reads as padding. Cutting words automatically at print time could leave broken
sentences, so the editor decides.

## ADR-029: News in brief: one line for news that isn't worth a story (28 November 2026)

**Decision:** A day's story is a full story or a **brief** (`ca_items.format`, "story" or
"brief"). A brief is one line in each language with its key fact, plus a quick MCQ,
written in one short AI call (`ca-briefs.ts`).

How a story becomes a brief:
- **At picking time:** the picking AI says whether an item is worth only one line. Its
  picking rules (the Editor-in-chief's notebook) are already in that prompt. When it
  doesn't say, the story type decides: appointment, day, award, agreement, index, sports,
  book, conference or person. Rajasthan news and must-know news (importance 3) are never
  briefs.
- **Daily limit:** up to "News in brief per day" (Magazine settings, default 10) go in,
  apart from the day's full stories, which no longer count them.
- **Your override:** each story card has "Make brief" / "Make full story", which writes
  it again in its new form. These changes are learnt by the Editor-in-chief as a new kind
  of pick change. The skipped news list has "Add as brief", which writes a brief from the
  article's text.

How briefs print:
- **Daily issue:** in "News in Brief / संक्षेप में" after the stories, grouped by
  section: two columns on A4, one card in the phone edition, a section in the web reader.
- **Revision and practice:** they are part of the 60-second revision page and the
  practice questions, so they count in the day's practice test.
- **Monthly and custom magazines** leave them out.

**Reason:** routine news needs one line, not a page. Briefs keep coverage high while the
issue, the AI cost and the editor's review time go down.

**Consequence:** migration `20261230090000_ca_item_format.sql` (safe to re-run). Until it
runs, every story is a full story, and "Make brief" / "Add as brief" ask for the
migration.

## ADR-030: Student accounts, linked to Telegram (14 December 2026). Replaces ADR-002 for paid features

**Decision:** Students can have an account (Supabase Auth), needed for paid features such
as RAS Mains answer writing. Free study stays open without signing in, as ADR-002 says.
- **Website:** Google through Lovable Cloud's managed OAuth flow, or email and password
  with a verification link (`/account`).
- **Telegram mini app:** a Telegram profile can be linked to one account
  (`profiles.user_id`). Opening the mini app signs a linked student in by itself: the
  server checks the signed `initData`, makes a one-time sign-in token for the account
  (`generateLink`, no email sent) and the browser trades it for a session (`verifyOtp`).
- **Telegram-only accounts:** where a feature needs an account and the student came from
  Telegram, "Continue with Telegram" makes one with an address that receives no mail
  (`tg-<id>@telegram.flashgyan.com`).
- **Connecting:** on `/account`, "Connect Telegram" links directly inside the mini app, or
  in a browser sends a one-use bot link (`/start link_<code>`, 30 minutes, stored in
  `bot_settings`). A Telegram-only account linked to that Telegram is **merged** into the
  website account: its rows move (`STUDENT_COLUMNS` in `_shared/tg-link.ts`) and it is
  deleted. Since ADR-057 the bot asks "Yes / No" before linking. A Telegram linked to another real account is never taken over.
- **Admins** never sign in through Telegram: their accounts need the admin sign-in with
  the authenticator code.
- **Google inside Telegram:** Google refuses sign-in in in-app browsers, so there the
  button opens `/account` in the phone's browser.

**Reason:** paid features need to know who paid, across the website and Telegram, where
most students arrive. Linking keeps one account per student without asking Telegram users
for an email first.

**Consequence:** migration `20261231090000_student_accounts.sql` (safe to re-run). Until it
runs, nobody is signed in through Telegram and "Continue with Telegram" / "Connect
Telegram" ask for it. Supabase Auth must allow sign-ups, with email confirmation on and
Google enabled (see SECURITY.md). Any account passes the admin area's sign-in check, so
every admin server function must keep its role check.

## ADR-031: RAS Mains answer writing is sold on the website, through Razorpay (15 December 2026)

**Decision:** The website sells mentor services: RAS Mains answer writing plans, paid
with Razorpay Checkout (test mode first). This is the one exception to paid features
living in the Android app.
- **Plans** (`aw_plans`) are made by the admin: price in paise **with GST included**,
  validity in days, answers a day (unused ones expire daily), full paper checks and
  mentorship calls as credits, AI pre-check and audit, on sale or not.
- **A purchase** (`aw_subscriptions`) keeps a copy of the plan as bought, so later edits
  don't change it. It starts as pending with a Razorpay order and becomes active when
  checkout's signed reply or Razorpay's webhook arrives, whichever comes first.
- **Credits** (`aw_credits`) are a ledger, granted once per purchase, and count only while
  their plan is active. Expiry is worked out from `ends_at`, so no job has to run.
- **The admin can give a plan** (a sale made elsewhere, a free plan, a replacement) and
  records **refunds by hand** after making them in Razorpay.
- **Buying needs an account** (ADR-030). In Telegram, "Buy" makes a Telegram-only
  account if needed; elsewhere the student signs in and comes back.
- The homepage card **starts hidden** (`home_settings.hide_answer_writing` defaults to
  true), so nothing is advertised before plans and Razorpay are ready.

**Reason:** answer checking is a service by people, sold to students who arrive on the
website and in Telegram, where Play billing can't be used. Razorpay is common in India
and works in Telegram's in-app browser.

**Consequence:** migration `20261231100000_answer_writing_plans.sql`, after
`20261231090000_student_accounts.sql` (both safe to re-run). Until it runs, the page says
plans open soon and the admin section asks for it. Secrets `RAZORPAY_KEY_ID`,
`RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`; until they are set, plans show
"Payments open soon" and the admin can still give plans. In Razorpay, add the webhook
`https://www.flashgyan.com/api/razorpay/webhook` for `payment.captured` and `order.paid`.

## ADR-032: Answer copies are one PDF made in the browser, with a code on every page (15 December 2026)

**Decision:** A student's answer (photos of pages, or a PDF) becomes **one PDF in the
browser** (`aw-pdf.ts`, pdf-lib): photos are shrunk to 1800 px, pages joined in order,
and every page is stamped at the top right with the copy's code and page number
(`AW-001234 · 2/5`). It is uploaded straight to private storage with a signed link; the
server only checks and files it.
- **Codes** come from a database sequence (`aw_copies.code`), so they are short, unique
  and readable aloud. They are in the file name too, so a copy checked in GoodNotes or
  Samsung Notes and uploaded again finds its way back (`copyCodeIn`).
- **Daily questions** are set for a day on **India time** and go to chosen plans (none
  ticked: every plan with daily answers). A student answers that day's questions only,
  up to their plans' answers a day; unused answers don't carry over. A copy started
  before midnight can still be sent for 30 minutes after.
- **Full answer sheets** from any test series spend one paper credit when sent, from the
  plan that ends soonest.

**Reason:** phones make large photos and the server has little time per request: doing the
joining and shrinking on the phone keeps uploads small and the server fast, and the
printed code is what keeps copies in the right place once evaluators work on them in
other apps.

**Consequence:** migration `20261231110000_answer_writing_copies.sql` (after the plans
migration; safe to re-run) adds `aw_questions`, `aw_copies`, `aw_copy_events`,
`aw_credits.copy_id` and the `aw-copies` bucket. Until it runs, students see "opens soon"
and the admin's Questions and Copies sections ask for it.

## ADR-033: Copies are checked by taking them from a queue, and approved by a mentor (15 December 2026)

**Decision:** Sent copies wait in one queue, oldest first. An evaluator **takes** a copy,
which is theirs for 24 hours (at most 5 at a time); if time runs out it goes back to the
queue. They download it (saved as `AW-001234.pdf`), check it wherever they like
(GoodNotes, Samsung Notes, paper and a scanner), upload the checked PDF (several at once,
each matched to a held copy by the code in its file name), enter marks (whole or half,
up to the question's marks or the paper's total) and overall feedback, and send it to a
mentor. A **mentor** approves it, which shows it to the student, sends them a Telegram
message and records the evaluator's pay for that copy, or sends it back with a note and
a fresh 24 hours. A mentor's own checking goes straight to the student. Copies waiting
more than two days are flagged as late for staff, mentors and the admin.
- **Pay** is set per person: one rate for a daily answer, one for a full paper. The admin
  pays outside the site and marks each person's earnings paid.
- Staff are added by the admin from existing accounts (email or Telegram), so staff use
  the same sign-in as students.

**Reason:** taking from a queue needs no one to hand out work, the hold stops two people
checking the same copy without leaving copies stuck, and checking outside the browser
lets evaluators use the tablet apps they already know; the code printed on every page and
kept in the file name keeps uploads on the right copy. A mentor's approval is the
quality check before a student sees marks.

**Consequence:** migration `20261231120000_answer_writing_staff.sql` (after the copies
migration; safe to re-run) adds `aw_staff`, `aw_earnings` and the checking columns on
`aw_copies`. Until it runs, `/checking` and the admin's Staff section ask for it. Checking
in the browser, AI pre-check and the AI audit of checked copies come later.

## ADR-034: Mentorship calls are asked for by the student and set by a mentor (15 December 2026)

**Decision:** A student with a call left on their plan asks for a call with a topic,
times that suit them and a mobile number, which spends one call credit (at most two
calls waiting at once). Any mentor can pick up the request on the checking page and set
the time with a **meeting link** (https, such as Google Meet) or as a **phone call**; the
student sees it on the answer writing page and gets a Telegram message. The mentor can
move or cancel it (with a reason; the student gets the call back), and after the time
marks it **done** with notes for the student (the mentor earns their call rate) or
**missed** (the call is used). The student can cancel only before a time is set.

**Reason:** this matches how mentors already work (their own Meet or Zoom, or a phone
call) without the site needing a calendar or video service, and keeps the student's
credit safe whenever the call doesn't happen through no fault of theirs.

**Consequence:** migration `20261231130000_answer_writing_calls.sql` (after the staff
migration; safe to re-run) adds `aw_calls`, `aw_credits.call_id`, `aw_staff.rate_call_paise`
and call earnings. Until it runs, students see "booking calls opens soon", and the
mentors' Calls tab and the admin's Calls section ask for it.

## ADR-035: The AI pre-check is SAATHI's answer check, run by the evaluator on demand (15 December 2026)

**Decision:** On a daily answer whose plan includes the AI pre-check, the evaluator presses
**AI pre-check**. The server sends the copy's PDF to SAATHI's existing `checkAnswer` (the
same reading of handwriting and RPSC-style marking as `/check`), streams progress with
pings like `/api/saathi/check`, and keeps the result on the copy (`aw_copies.ai_precheck`).
The evaluator sees suggested marks, criterion scores, strengths, missing points,
improvements and what SAATHI read; the mentor sees the AI's marks and verdict beside the
evaluator's when approving. Students never see it; their marks are the evaluator's.
A question needs typed text. (Full answer sheets are pre-checked too since ADR-039.)

**Reason:** one marking engine for the whole site keeps AI marks consistent with what
students get from `/check`; running it on demand spends AI only on copies someone is
checking, and streaming keeps the request alive through a minute-long read.

**Consequence:** migration `20261231140000_answer_writing_precheck.sql` (after the calls
migration; safe to re-run) adds `ai_precheck` and `ai_precheck_at`. Before it runs the
pre-check works but isn't kept.

## ADR-036: The AI audit judges the checking, is run by the mentor, and only advises (15 December 2026)

**Decision:** On a copy waiting for approval whose plan includes the AI audit, the mentor
presses **AI audit of the checking**. The server sends the checked PDF, with the
evaluator's marks and feedback and the question, to SAATHI's model with a fixed system
prompt that judges the checking, not the answer: thoroughness out of 10, pages with
comments, whether the marks look low, fair or high for the comments, up to four concerns
and a one-line summary. Any concern, or marks that look low or high, makes the finding
"look closely"; otherwise "checking looks fine". The result streams with pings (shared
with the pre-check in `aw-ai-stream.server.ts`) and is kept on the copy
(`aw_copies.ai_audit`). Only mentors see it, and it never approves or sends back by
itself. It works on daily answers and full papers alike.

**Reason:** the mentor's approval is the quality gate, so the audit helps there, at the
moment of deciding, and spends AI only on copies a mentor is looking at. Keeping it
advisory avoids an AI rejecting an evaluator's honest work, and keeping the system prompt
identical across calls lets prompt caching work.

**Consequence:** migration `20261231150000_answer_writing_audit.sql` (after the pre-check
migration; safe to re-run) adds `ai_audit` and `ai_audit_at`. Before it runs the audit
works but isn't kept.

## ADR-037: Copies are checked in the browser by writing marks into the PDF on the device (16 December 2026)

**Decision:** The checking desk's **Check in browser** opens the copy's pages (pdf.js) with
a pen, highlighter, text notes, ticks and crosses, an eraser, undo and zoom. Marks are
kept as shapes in page units, and **Save checked copy** writes them into the PDF with
pdf-lib (lines as vector paths, text as a sharp image so Hindi comes out as typed) and
uploads it through the existing checked-upload flow, replacing any earlier checked PDF.
Nothing changes on the server or in the database. While checking, the marks are kept in
the browser's local storage per copy; marks on the answer stay editable after saving. A
checked PDF uploaded later from a notes app wins over an older draft, and checking can go
on over such a PDF (those marks are then flattened into the new one). With a stylus, the
stylus writes and a finger scrolls, so a resting palm doesn't mark the page; without one,
a finger writes and two fingers scroll.

**Reason:** evaluators without a tablet notes app, or on a laptop, can check without
downloading and re-uploading, and the result is the same kind of checked PDF the rest of
the flow (mentor approval, AI audit, student download) already handles. Doing it on the
device keeps the server simple and the original pages untouched, and the copy code stamp
stays on every page.

**Consequence:** no migration. A draft lives only on the device it was made on; saving is
what shares the checking.

## ADR-038: Test series are sold on their own through a hidden plan, with a window and a deadline (16 December 2026)

**Decision:** FlashGyan's own test series are bought separately from plans. Each series
(`aw_series`) points at a hidden `aw_plans` row that holds its price, access days, sale
state and AI audit option (no daily answers, credits or calls), so buying, the Razorpay
webhook, sales, refunds and "give a plan" are the plans' own code; series plans are kept
out of the plan lists. A test (`aw_tests`) has a question paper that opens at a set time
and an answer sheet deadline, both entered on India time; an upload started before the
deadline can still be sent for 30 minutes after. Answer sheets are copies of kind `test`
(one per student and test), checked like any copy with the test's total marks and paid
at the full-paper rate, and they use no plan credit. Once the deadline and its grace have
passed, a student with a checked sheet sees their rank (ties share a rank) and the share
of the others they scored above, among approved sheets so far, with how many are still
being checked; the model answers and discussion link show then too. No names are shown.

**Reason:** a hidden plan reuses a tested payment path instead of a second one, and keeps
refunds and hand-given access in one place. A window with a deadline suits working
students while results still come out together, and holding ranks and model answers
until the deadline keeps them from leaking to those still writing.

**Consequence:** migration `20261231160000_answer_writing_test_series.sql` (after the
audit migration; safe to re-run) adds `aw_series`, `aw_tests`, `aw_copies.test_id` and the
`test` copy kind. Until it runs no series show, the admin section asks for it, and plans
work as before. Changing a series' price or access affects new purchases only, as for
plans.

## ADR-039: Full answer sheets are pre-checked question by question in one read (16 December 2026)

**Decision:** The evaluator's **AI pre-check** also works on full answer sheets and test
series sheets whose plan or series includes it. The server sends the sheet, and for a test
the test's question paper first, to SAATHI's model in one call with a fixed system prompt
(`aw-sheet-check.ts`): for each question, its number and wording (from the paper, or read
off the sheet), the marks it carries when shown, suggested marks in whole or half marks
on RPSC's scale, a one-line comment and up to three missing points, with unanswered
questions at 0; then strengths, what to improve and a summary. The server, not the AI,
adds up the total and keeps each question's marks within what it carries; a test's total
is its set marks, a full paper's the sum when every question shows its marks. The result
streams with pings and is kept in `aw_copies.ai_precheck` with `kind: "sheet"` (daily
results keep their shape). Admin can now switch the AI pre-check on for a test series.

**Reason:** daily answers are marked by `checkAnswer`, which handles one question; a full
paper has 20 or more, and one read of the whole sheet is cheaper and faster than a call per
question. Working out totals on the server keeps the suggestion consistent with the marks
it lists, and the question paper lets the AI mark against what was actually asked.

**Consequence:** no migration; the existing `ai_precheck` column holds both shapes. Series
made before this have the pre-check off until an admin switches it on, and as with plans,
the switch applies to new purchases.

## ADR-040: Daily model answers open after sending or when the day ends (17 December 2026)

**Decision:** Each daily question can have a model answer, typed and/or a photo or PDF,
added in the question form. A student sees it under the question as soon as they've sent
their answer, and every question of their plans from the last 30 days appears in a "Model
answers" list once its day (India time) has ended, whether they answered it or not.
Evaluators and mentors see it on the daily copy they're checking. The columns are read
with their own query, apart from the question's, so every page works before the
migration: there are just no model answers, and the form asks for the migration.

**Reason:** comparing with a model answer straight after writing is when it teaches most,
and holding it until then (or the day's end) keeps it from being copied into that day's
answers. Answers expire daily, so a student who missed a day still learns from it.
Showing it to evaluators makes checking more consistent across them.

**Consequence:** migration `20261231170000_answer_writing_model_answers.sql` (after the
test series migration; safe to re-run) adds `model_answer`, `model_path` and `model_type`
to `aw_questions`.

## ADR-041: Copies sent through the Telegram bot are made by the website (17 December 2026)

**Decision:** A student with a linked Telegram sends an answer writing copy with the bot's
`/copy` (or the menu's 📝 button): they choose today's question, a full answer sheet
(and type its name) or an open test, send photos or a PDF, and tap Send. The bot keeps only
the Telegram file ids (`bot_copy_sessions`, pages ordered by message) and, in the
background, sends them to the website's `/api/aw/telegram`, signed with a key made from
the bot token. The website fetches the files from Telegram, makes the PDF with the code
on every page, and sends it through `startCopy` and `submitCopy`. When a mentor approves
any copy of a student with a linked Telegram, the checked PDF arrives in the bot with the
marks and feedback, followed by a daily question's model answer.

**Reason:** the plan, daily, credit and deadline rules live in the website's server code;
calling it keeps one set of rules instead of a second copy in the bot. Signing with the
bot token needs no new secret. Sending every checked copy to Telegram (not only bot-sent
ones) reaches students where they already are.

**Consequence:** migration `20261231180000_answer_writing_telegram_copies.sql` (after the
model answers migration; safe to re-run) adds `bot_copy_sessions` and `bot_copy_add_file`.
Until it runs, `/copy` says to use the website. The bot must be redeployed in Lovable after
merging, and it calls the site at `SITE_URL` (default `https://www.flashgyan.com`). Images
can't be shrunk on the server, so a photo sent as a file is limited to 5 MB.

## ADR-042: Coupons lower the order's price; GST invoices are made on request (17 December 2026)

**Decision:** The admin makes coupon codes (percent or rupees off, for chosen plans and
test series or all, optional dates, a total use limit and once per student). A student
types one under a buy button; the server checks it again when the order starts and makes
the Razorpay order for the price after it, keeping the coupon, the price before it and the
discount on the purchase. What is left to pay is either nothing or at least ₹1 (Razorpay's
minimum): a coupon that takes the whole price starts the plan at once, with no payment,
recorded as a `coupon` sale. Paid uses are counted after payment, free ones claimed within
the limit before the plan starts. Every paid purchase gets an invoice number in order
within its prefix and financial year (`FG/2026-27/0001`), given after payment, or on the
first download for earlier sales. The invoice PDF is made on the server each time it is
downloaded, from the admin's business details: prices include GST, so the tax is taken
out of the amount paid (18% by default), as CGST and SGST when the place of supply is
the seller's state (or the student's state isn't known) and IGST otherwise. Students can
add a name, GSTIN and state to print on it.

**Reason:** lowering the order's amount keeps one price check (the webhook compares the
amount paid with the purchase) and shows the discount on the invoice. Making the PDF on
request needs no storage and always uses the current details; the number, not the file,
is what must never change. Business details are settings, not code, because they belong
to the business and can change.

**Consequence:** migration `20261231190000_answer_writing_invoices_coupons.sql` (after the
Telegram copies migration; safe to re-run) adds `aw_coupons`, the invoice settings and
counters, the purchase's coupon, discount, invoice number and billing columns,
`aw_assign_invoice`, `aw_use_coupon`, and the `coupon` sale source. Until it runs,
buying without a coupon works, coupons say they're not switched on, and invoices aren't
offered. Invoices appear once the legal name, GSTIN, address and state are saved in
Admin → Coupons & invoices. A paid sale may go slightly over a coupon's use limit when
several students pay at once. Refunds still need a credit note made by hand.

## ADR-043: Re-evaluation is once per copy, answered by another mentor (17 December 2026)

**Decision:** A student can ask for a re-evaluation of any checked copy (daily answer,
full answer sheet or test sheet) once, within 7 days of getting it back, with a reason of
at least 20 characters. Mentors see open requests in a Re-evaluation tab on the checking
page with the reason, the marks given, the answer and the checked copy. A mentor answers
by giving the marks after looking again (the same marks keep them), a reply, and
optionally a new checked PDF. The mentor who checked or approved the copy can't answer it
while another mentor is active. The copy's marks (and checked PDF, if replaced) change in
place; the request keeps the marks before and after and the earlier file's path. The
student sees the outcome and reply under the copy, and a linked Telegram gets the message
and the new PDF. It is free and earns the mentor nothing extra.

**Reason:** a single, time-limited request with a reason keeps the load predictable
while giving students a fair second look. A different mentor makes the second look
independent. Changing the marks in place keeps one score per copy, so progress charts and
test ranks need no special case.

**Consequence:** migration `20261231200000_answer_writing_reevaluations.sql` (after the
coupons and invoices migration; safe to re-run) adds `aw_reevals`. Until it runs, students
aren't offered re-evaluation and mentors don't see the tab. The admin sees requests,
waiting and answered, above the copies list in Admin → Copies. A test's ranks can change
after results are out if a re-evaluation changes a sheet's marks.

## ADR-044: The answer writing overview is worked out on each visit (17 December 2026)

**Decision:** Admin → Mains answer writing → Overview reads the purchases, copies,
re-evaluations, calls, tests and staff work when it opens (and on refresh) and works out
the figures on the server: months and days run on India time, "paid" means Razorpay sales
that are active or ended (not refunded or cancelled), this month is compared with the
same number of days of last month, and the time to check is the median from sending to
approval over the last 30 days, with the share back within the 48-hour target. Each part
is read on its own, so a part whose migration hasn't run is left out instead of failing
the page.

**Reason:** at the current size (thousands of rows) reading live is fast and always
right, with no counters to keep in step or jobs to run. Comparing with the same days of
last month avoids a month-start dip looking like a fall.

**Consequence:** no migration. If purchases grow past about 20,000 rows, the sales part
should move to a database view or a daily summary table.

## ADR-045: Daily answers are counted per question; copies carry a paper, subject, chat and rating (17 December 2026)

**Decision:** students can send daily answers to any questions, not only the day's posted
ones. They pick a paper and subject from a list the admin edits, add files, and say how
many questions each file holds ("continues" for a page that carries on an answer); each
question uses one of the day's answers, counted from copies started that India day. A
posted question is always one. Full answer sheets still use one check each and ask for a
paper and subject (or the whole paper) but no count; test sheets ask for neither. Each
copy has a text chat with its evaluator and the mentors, open until 14 days after it is
checked, with team replies sent on Telegram; and the student can give 1–5 stars with a
comment for 7 days after it comes back. Evaluators are paid the daily rate per question.

**Reason:** students practise from books and coaching material as much as from our
questions, and a photo per question or one PDF of several is how they write. Counting per
question keeps the plan's daily number meaningful. Chat on the copy answers small doubts
without a call; ratings give mentors a signal on each checker.

**Consequence:** migration 20261231210000 adds `aw_subjects` (with a starting RAS Mains
list), the copy columns `paper`, `subject`, `question_count` and `parts`, `aw_messages`,
`aw_chat_seen` and `aw_ratings`. Before it runs, uploads work as before (no paper or own
questions, one answer per copy), and chats and ratings stay hidden. A copy of a student's
own questions is read by the AI pre-check and audit as a sheet of several questions.

## ADR-046: Progress by subject is worked out in the browser from the student's copies (17 December 2026)

**Decision:** the progress panel adds a "By subject" view: each paper and subject a
student has sent copies for, with the average score, copies checked and waiting, and the
change of the last three scores against the ones before (once there are five), sorted
weakest first, plus the subjects on the admin's list with nothing sent. It is worked out
by `subjectProgress` in `aw-progress.ts` from the same copies the desk already loads.
Mentors, the evaluator holding a copy, and the admin can open the same panel for that
copy's student.

**Reason:** papers and subjects on copies (ADR-045) make it possible to say where a
student is weak, which is what they and their mentor most need; the copies are already
loaded, so no new table or job is needed.

**Consequence:** no migration. Copies sent before papers and subjects existed, or
before the migration ran, don't appear by subject.

## ADR-047: Answer writing reminders run from the background tick and are claimed before sending (17 December 2026)

**Decision:** the website sends four reminders through the bot to students with a plan
and a linked Telegram: a morning note (default 07:00 India time, sent up to 4 hours
late) with the day's answers left and our questions, an evening nudge (default 19:30, up
to 3 hours late, never past midnight) if no daily answer was sent, a reminder within 6
hours of a test's deadline if the sheet isn't sent, and one within 3 days of a plan's end
if checks or calls are unused. They run on the existing tick's full minutes (every five),
not a new schedule. Each is inserted in `aw_reminders` (unique per student, kind and day,
test or plan) before it's sent, so overlapping ticks can't send it twice; a failed send
gives the claim back unless the student blocked the bot. A step sends at most 120 within
25 seconds; the rest go on the next tick. Students turn them off on the page or with
`/reminders off`; the admin sets the times or stops them all.

**Reason:** the tick already runs every minute with its own secret, so no new cron SQL
for the admin to run; claiming first is the simplest way to make sending exactly once.

**Consequence:** migration 20261231220000 adds `aw_reminders` and `aw_reminder_prefs`;
before it runs, nothing is sent. The bot needs redeploying for `/reminders`; the rest
works without it. Reminders depend on the current affairs tick schedule being set up.

## ADR-048: Staff are paid by period, with a payout record per person (17 December 2026)

**Decision:** the admin pays evaluators and mentors for a period of India days (last
month by default). The Staff section shows each person's unpaid earnings in it, lets the
admin pick who to pay, download the amounts and every copy and call as CSV (made in the
browser from the same data), and mark them paid with an optional UPI or bank reference.
Each person paid gets an `aw_payouts` row (period, amount, items, reference, admin), and
their earnings are stamped with it only where `paid_at` is still empty; the row is then
corrected to what was actually marked, or removed if another admin got there first. The
row's "Paid" button stays, as a payout from the first unpaid day to today. Staff see their
own payouts on the checking page. Money still moves outside the site.

**Reason:** paying per period matches how staff are paid (monthly or twice a month) and
leaves late approvals for the next period; a record per payout lets a payment be traced
back to its copies and calls when someone asks.

**Consequence:** migration 20261231230000 adds `aw_payouts` and `aw_earnings.payout_id`;
before it runs, marking paid works but keeps no history. Earnings paid before it have no
payout record.

## ADR-049: Late-copy alerts go to mentors from the background tick, once per copy and stage (17 December 2026)

**Decision:** a copy not yet back with its student (submitted, being checked or with a
mentor) is flagged when it has waited the admin's hours since sending (36 by default,
6–47) and again once it passes 48 hours, the turnaround promised to students. A copy
first seen after 48 hours gets only the late alert. Each tick's flagged copies go to
every active mentor with a linked Telegram in one message (late first, at most 15 lines),
and the evaluator holding a copy gets their own. Each copy and stage is inserted in
`aw_late_alerts` before sending; if Telegram fails for everyone the claims are given back,
and while no one can be told (no mentor has Telegram) nothing is claimed.

**Reason:** the tick already runs every five minutes, as for reminders; one message per
tick keeps mentors' chats readable, and claiming first keeps each alert to once.

**Consequence:** migration 20261231240000 adds `aw_late_alerts`; before it runs, no alert
is sent. The admin panel lists mentors who would get nothing because Telegram isn't
linked.

## ADR-050: Ready-made feedback is one table, team comments having no owner (17 December 2026)

**Decision:** evaluators add ready-made comments to a copy's feedback with one tap. The
team's comments (no owner) are kept by mentors and the admin; every staff member can keep
up to 100 of their own. A comment can be limited to a paper, or a paper and subject, and
the checking page shows those that fit the copy: its subject's first, then its paper's,
then general ones, the checker's own before the team's at each level. A comment is added
on a new line of the feedback, which stays editable, and not twice in a row.

**Reason:** one table with an optional owner keeps both lists and their rules in one
place; limiting by paper and subject keeps the chips few on each copy.

**Consequence:** migration 20261231250000 adds `aw_feedback`; before it runs, no chips are
shown and the admin's editor asks for it.

## ADR-051: A renewal is the same plan bought again, queued after the current one (17 December 2026)

**Decision:** there is no separate renewal product. When a student buys (or a coupon makes
free, or the admin gives) a plan they already have running or queued, the new purchase
starts when the last of those ends and runs its full validity; its checks and calls count
from then. Test series always start at once. A student's active plans are those that have
started; a queued one shows as the renewal on "Your plan". `aw_subscriptions.paid_at`
records when a plan was bought, so invoices and the overview date sales by payment, not by
the later start. The plan-ending reminder now goes to every plan ending within 3 days that
isn't renewed, with a Renew button, instead of only plans with unused checks or calls.

**Reason:** the student chose renewal that loses no days; reusing the purchase flow keeps
coupons, invoices and the webhook as they are. Unused checks and calls still end with their
own plan, as before.

**Consequence:** migration 20261231260000 adds `paid_at` (filled in for past purchases);
before it runs, a renewal starts when it's paid for, as every purchase did.

## ADR-052: SAATHI's metered AI actions need a student account (17 December 2026)

**Decision:** asking SAATHI, making a quiz from an answer and checking a Mains answer on
the website require a verified student session. The two streaming API routes validate the
Bearer token before parsing the request or starting work; the quiz server function uses
`requireSupabaseAuth`. Website visitors see a sign-in link. In the Telegram mini app, the
first AI action reuses the Telegram-linked account or creates a Telegram-only one, as
ADR-030 already provides. Non-AI free study remains open without an account.

**Reason:** anonymous callers could spend the project's paid Claude credits. The existing
per-IP and site-wide rate limits remain as additional protection, not a replacement for
knowing who is calling.

**Consequence:** signed-out website visitors can no longer use these three AI actions until
they sign in. The Telegram bot is unchanged: it authenticates Telegram updates separately.
No database migration is needed.

## ADR-053: The question calendar plans on the existing day column (18 December 2026)

**Decision:** daily questions already go live on their `aw_questions.day` and the morning
reminder already lists them, so the calendar adds planning only: a month view of how many
questions each day has, a warning for the next 7 days with none, pasting many typed
questions placed on days in the browser (with a preview) and saved in one insert, and
copying a question to other days as new rows. A copy shares the original's file; deleting a
question removes its file only when no other question uses it. Model answers are not
copied, since each day's is written for that day.

**Reason:** no new table or job is needed, so it works with no migration, and the student
page, reminders and copies stay unchanged.

**Consequence:** no database migration. Positions for pasted and copied questions come from
the day's count when saved, so two admins adding to the same day at once may share a
position; the order then falls back to the database's.

## ADR-054: RAS Bandhu reads SAATHI's knowledge base through a signed bridge (19 December 2026)

**Decision:** Mains answer writing and SAATHI for RAS are moving to RAS Bandhu, a separate
Lovable project. The knowledge base (uploaded books, the search index and the syllabus
topics) stays here, because current affairs, flashcards, Atlas, papers and posts use it.
RAS Bandhu's server calls `POST /api/kb/search` (passages for a question) and
`POST /api/kb/topic` (the nearest RAS Mains syllabus topic). Each request is signed with
HMAC-SHA256 over its raw body with `KB_BRIDGE_SECRET` (`X-KB-Signature`) and carries a
millisecond `ts`; unsigned, badly signed or more than five minutes old or ahead is refused
before any work.

**Reason:** one place to upload material, and no second copy that drifts. The bridge only
searches, so RAS Bandhu can't change anything here. Rewriting follow-up questions, ranking
the passages and writing the answer stay in RAS Bandhu with its own AI key.

**Consequence:** FlashGyan pays for embedding each bridged question (Gemini); the bridge is
limited to 120 requests a minute in total and logs status, count and time only (never the
question). Search returns the passages the website's SAATHI would consider (hybrid search,
with the English version of a Hindi question searched too), with the knowledge base's
version so RAS Bandhu can drop cached answers when material changes. If FlashGyan is down,
SAATHI on RAS Bandhu says it can't search; RAS Bandhu's answer writing doesn't use it.

## ADR-055: RAS Bandhu imports the Mains material through the bridge (19 December 2026)

**Decision:** `POST /api/kb/mains` (signed and time-checked like the other bridge routes)
lists, a page of up to 50 at a time in id order, the word limits
(`saathi_answer_formats`), blueprints (`saathi_blueprints`, every version) and model
answers (`saathi_model_answers`, with their analysis and embedding). RAS Bandhu's admin
imports them with one button; importing again updates what changed.

**Reason:** the Mains answer check moved to RAS Bandhu with its own copy of this material
(its ADR-003), and copying it by hand (SQL exports with 1,536-number embeddings) is slow and
easy to get wrong. Carrying the embeddings means RAS Bandhu doesn't pay to embed them again;
both projects use the same Gemini model.

**Consequence:** anyone holding `KB_BRIDGE_SECRET` can read the model answers and blueprints,
which are admin content; the secret is only in the two projects' server secrets. Nothing a
student wrote is in the export (no `saathi_blueprint_scores`, no analysis errors). Once RAS
Bandhu runs the Mains check, edits made here no longer reach it unless it imports again.

## ADR-056: Document and spreadsheet dependencies use patched releases (23 December 2026)

**Decision:** remove the old `seroval`, `seroval-plugins` and `dompurify` overrides so
TanStack and Mermaid can resolve patched releases. Use `pdfjs-dist` ^6.5.438, Mermaid
^11.16.1 and Mammoth ^1.12.3. Install SheetJS from its pinned 0.20.3 CDN tarball
(`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`) rather than the stale 0.18.5 npm
release.

**Reason:** these versions address the requested security advisories while preserving the
existing PDF, diagram, Word and spreadsheet APIs. SheetJS distributes its current builds
through its own CDN.

**Consequence:** keep the SheetJS CDN URL pinned; replacing it with an npm version would
restore the old vulnerable line. The dependency scanner reports that it cannot check this
URL package, so its installed version must be inspected directly. PDF text extraction and
canvas rendering, Mermaid SVG rendering, Word conversion and both knowledge and MCQ
spreadsheet imports were exercised with local fixtures after the upgrade.

## ADR-057: The bot asks before linking, and refuses unsigned updates (23 December 2026)

**Decision:**
- `/start link_<code>` no longer links at once. The bot shows the account the code belongs
  to (masked email, or the first name for a Telegram-only account) with "✅ Yes, connect"
  and "No" buttons (`lk:<code>` / `lk:no`), and uses the code up only on Yes. When this
  Telegram has a Telegram-only account, the question says its plans, credits and copies
  will move.
- A merge moves every student table (`STUDENT_COLUMNS`: subscriptions, credits, calls,
  copies, re-evaluations, ratings, chat read-markers and the student's chat messages), not
  only three; deleting the Telegram-only account used to delete the rest, including
  mentors' call earnings. Reminder markers and settings go with the old account.
- The bot refuses every update when no webhook secret is stored or the settings can't be
  read, and reads only its own settings rows (an unfiltered read stops at 1,000 rows, and
  link codes live in the same table).
- At most 10 link codes per account an hour; expired ones are deleted when a new one is
  made.
- `initData` older than an hour can't mint a sign-in token, make a Telegram-only account
  or link one (reading it for counting stays at a day).

**Reason:** the security audit of 23 December 2026 found that anyone could send a student
their own link and take the student's Telegram (and a Telegram-only student's purchases),
and that the bot accepted fake updates whenever its secret was missing.

**Consequence:** the webhook secret must be set (Admin → Telegram bot → Connection) before
the bot is redeployed, or the bot ignores Telegram. Inside the mini app, a student who left
it open for over an hour and then signs in is asked to close and reopen it.

## ADR-058: Money and limits are counted in one database step (23 December 2026)

**Decision:**
- Coupon uses go through `aw_claim_coupon` (migration `20270101090000_audit_money_limits`):
  it locks the coupon row, checks its limit and, for a once-per-student coupon, inserts the
  student's `aw_coupon_claims` row, then counts the use. A free plan that fails to start
  gives its claim back (`aw_unclaim_coupon`). A quote counts other students' unpaid orders
  from the last 30 minutes against a limited coupon.
- A daily copy is sent by `aw_send_daily`: an advisory lock per student, the count of that
  student's daily questions on the day the copy was started, and the move from draft to
  submitted with its pages, file and question parts, all in one transaction. The server
  still checks the same limit first, for a clear message.
- SAATHI ask, quiz and check limits are keyed by the verified account, not the IP. The
  answer check counts before the AI call and gives the count back when the check fails.
- Payouts carry `as_of`, when the admin's preview or staff list was read; only earnings
  made up to then are marked paid.
- Razorpay orders use `payment_capture: 1`; checkouts are limited to 10 an hour per
  student; webhook bodies are capped at 256 KB; an amount mismatch is logged and answered
  200.
- Answering a re-evaluation removes only a new upload when it fails.

**Reason:** the security audit of 23 December 2026 found that several taps at once could
use a once-per-student coupon more than once (each a free plan), send more daily answers
than the plan allows, and run more answer checks than the daily three; that SAATHI's
per-IP limits were easy to avoid by changing address and shared by students on one
network; that a payout could mark earnings the admin never saw; and that a failed
re-evaluation answer could delete the copy's current checked PDF.

**Consequence:** until the migration is run in Lovable's SQL editor the website keeps the
old behaviour (coupons through `aw_use_coupon`, the daily check in server code only, a
failed check stays counted). Students behind one network no longer share one SAATHI limit;
each account has its own.

## ADR-059: Students can delete their account; money records stay (23 December 2026)

**Decision:**
- The account page has "Delete my account". The student types DELETE; the server
  (`deleteMyAccount`) refuses staff and admins, allows 3 tries an hour, runs
  `aw_forget_user`, deletes the auth user, then removes the student's copy files
  (answers, checked copies, earlier checked copies and unsent uploads).
- Migration `20270101100000_account_deletion` makes `aw_subscriptions.user_id`,
  `aw_earnings.staff_id` and `aw_payouts.staff_id` nullable with `ON DELETE SET NULL`, so
  purchases (and their invoices) and staff pay are kept. Admin lists show "Deleted
  account"; renewals and reminders skip them; payouts skip earnings without a person.
  An earning's link to the copy or call it was for is cleared (not cascaded) when the
  student's copy or call is deleted, so evaluators' and mentors' pay, paid or not, stays.
- `aw_forget_user` deletes unpaid orders and unused link codes, and for the Telegram
  linked to the account its profile, bot sessions, bot user row and events, and SAATHI
  chat memory. Rate-limit counters stay until swept (two days), so deleting and remaking a
  Telegram-only account doesn't reset the day's answer checks.

**Reason:** the security audit of 23 December 2026 found there was no way for a student to
delete their account, and that deleting a user (for example from the Supabase dashboard)
deleted their purchases, invoices and staff earnings with them, including the earnings of
the evaluators and mentors who checked that student's copies or took their calls.

**Consequence:** until the migration is run in Lovable's SQL editor, "Delete my account"
says it isn't available yet and deletes nothing. An admin who deletes a user from the
Supabase dashboard after the migration keeps that user's invoices and pay records.

## ADR-060: Headers, upload limits and database checks (23 December 2026)

**Decision:**
- Every response carries security headers (`src/lib/security-headers.ts`). The enforced
  Content Security Policy only limits framing (this site, Telegram's web clients and
  Lovable's editor), plugins and `<base>`; scripts and styles stay unrestricted for now.
  Strict-Transport-Security leaves out subdomains.
- `submitCopy` moves a student's upload out of reach of its link before checking it, and
  puts it back if the check or a limit fails.
- `readPage` fetches only public http(s) links, follows redirects itself (each checked,
  at most 5), and reads at most 3 MB of a page or 40 MB of a PDF.
- Atlas place and district views are counted within per-address and site-wide limits.
- Migration `20270101110000_audit_hardening`: the `aw-copies` bucket's size and type
  limits; CHECK constraints on marks, amounts, coupon percents and payout items (added
  `NOT VALID`, validated when existing rows pass); no `anon`/`authenticated` grants on
  tables with row security and no policies; the four bot admin policies on
  `private.has_role`; a new scheduler secret from the secure random source, written into
  the scheduled jobs, once.

**Reason:** the security audit of 23 December 2026 found no security headers, a window in
which a student could replace a checked copy before it was sent, no database limits on
uploads or values, server-only tables still granted to the public keys, broken bot
policies, a guessable scheduler secret, an admin link reader that would fetch internal
addresses without a size limit, and atlas counters anyone could inflate.

**Consequence:** the app can no longer be shown in a frame on other sites. A copy file
uploaded with a type other than PDF or an image is refused by storage. If some existing
rows break a new check, the migration says so and the check covers new rows only.

## ADR-061: Answer writing and SAATHI hand over to RAS Bandhu by a switch (24 December 2026)

**Decision:** RAS Bandhu's TASK-025 is one switch in Admin → Home, stored in `bot_settings`
(`ras_handover`: on, RAS Bandhu's address, its bot's username), off by default. While it's
on: `/answer-writing`, `/saathi`, `/checking` and `/account` redirect to the same page on
RAS Bandhu (307 from the server, or in the browser for pages rendered there); their
homepage cards and sitemap entries go; the tick stops answer writing reminders and
late-copy alerts; and the bot answers `/ask`, `/answer`, `/check`, `/copy`, `/reminders`,
free text sent to SAATHI and answer photos with a link to the RAS Bandhu bot, dropping any
half-done check or copy, and leaves the copy button off its menu. The admin pages, the
payment webhook and the API routes (including RAS Bandhu's knowledge bridge) are unchanged.
A missing or malformed setting, or one without a valid `https://` address, counts as off.

**Reason:** the hand-over must happen on the day rasbandhu.com launches, without waiting
for a merge and a Lovable publish, and must be reversible at once if RAS Bandhu has a
problem. `bot_settings` already holds the bot's settings and is readable only on the
server, so no migration is needed. The homepage's visibility settings are left untouched,
so turning the hand-over off restores the old homepage.

**Consequence:** copies still waiting for checking on FlashGyan can't be checked once it's
on (the checking page redirects), so the team finishes or moves them first. Students'
past purchases, invoices and copies stay in FlashGyan's database for the admin.

## ADR-062: Files and images are downloaded from storage once, not once per view (27 December 2026)

**Decision:** two changes cut repeat downloads from FlashGyan's storage, the likely bulk of
its data sent out (about 5 GB since 17 December). (1) The bot keeps the `file_id`
Telegram returns after sending a photo or file, in `bot_settings` as `tg_file:<link>`,
and sends that id to everyone after the first person; a kept id Telegram rejects is
dropped and the link sent again once. (2) Flashcard images get one signed link per image
for 30 days, kept in memory and in `bot_settings` (`img_url:<bucket>/<path>`), handed out
again while at least 7 days remain. New flashcard, MCQ and banner images are made
smaller in the admin's browser before upload (1600 px on the longest side, WebP, JPEG
where WebP isn't available; banners 2000 px; GIFs and images under 300 KB that fit are
kept as they are) and stored with a one-year cache time, since every upload has a new
path. "Shrink old images" in Admin → Home does the same for earlier uploads, through the
usual upload functions.

**Reason:** a photo or PDF sent by link makes Telegram download it again for each
person, so a 5 MB file broadcast to 1,000 people can be 5 GB. A new signed link on every
read made browsers download each image again on every visit, and the homepage demo did
that for every visitor; full-size phone photos made each of those downloads up to 5 MB.
`bot_settings` is readable only by the service role and already holds server state, so
no migration is needed.

**Consequence:** a student can keep using an image link for up to 30 days instead of 7,
but only for images they could already see; replacing or deleting an image still
removes its file. MCQ images already stored a long-lived signed link and are unchanged
apart from the smaller uploads.

