# Product Requirements: FlashGyan

> Drafted on 4 November 2026 from the code as it is. The owner should check the parts
> marked **Owner** (goals, priorities and success measures), which code cannot show.

## Product

FlashGyan helps students prepare for **Rajasthan state competitive exams**, set by RPSC
and RSSB: RAS, REET, PSI, Patwari and others. Content is in English and Hindi.

It has four parts:

| Part | Who uses it | Where |
| --- | --- | --- |
| Android app (`com.flashgyan`) | Students | Google Play; separate repository |
| Website | Students | www.flashgyan.com (this repository) |
| Telegram bot and channel | Students | Telegram; bot in this repository; the website links to @RASbandhu |
| Admin tools | The FlashGyan team | `/admin` on the website |

## Problem

Students preparing for these exams mostly read PDFs and coaching notes passively, follow
current affairs from scattered sources, and rarely get feedback on Mains answer writing.
Good material in Hindi is hard to find.

## Users

- **Aspirants for Rajasthan state exams**, mostly on Android phones, many studying in
  Hindi, many arriving through Telegram.
- **The FlashGyan content team** (admins), who turn books, newspapers and past papers
  into cards, quizzes, magazines and the atlas.

## North star

**Goal:** exam aspirants master what RAS, PSI and other state exams ask.
**Metric:** practice sessions completed to their summary page each day.
(Set by the owner in Lovable on 4 November 2026; also in `.lovable/north-star/north-star.md`.)

Counted since 4 November 2026 in **Admin → System → Practice sessions**, by day and by kind:
flashcards and MCQ practice when they reach the summary page, MCQ tests when they reach
the result page. Each session counts once; no student is identified.

## Goals

1. Let students study effectively for free on the website and in Telegram.
2. Bring students to the Android app (paid Premium, through Google Play subscriptions).
3. Let a small team produce a large amount of accurate, bilingual exam content with AI help.

**Owner:** confirm the order of these goals and add targets (e.g. sessions per day, installs per month).

## Features: students

| Feature | What it does | Route |
| --- | --- | --- |
| Homepage | Pitch, app download, 5-card demo, feature picker | `/` |
| Flashcards | Decks by subject and topic; flip and rate recall; summary | `/flashcards`, `/practice/$deckId`, `/decks/$deckId` |
| MCQ practice | Questions with instant feedback and explanations | `/mcq-practice`, `/practice-mcq/$testId` |
| Current affairs reader | Each posted day's stories (Hindi/English, text size, dark pages, section tabs) and a practice test of its MCQs; opened from the channel's caption, in the Telegram mini app when its link is set | `/current-affairs`, `/current-affairs/$date` |
| MCQ tests | Timed tests, marked +1 / −⅓, with review | `/mcq-tests`, `/mcq/$testId` |
| SAATHI | AI study assistant that answers **only** from FlashGyan's study material, with sources; also marks Mains answers (typed or photos) | `/saathi` |
| Rajasthan Atlas | Interactive map: districts, places, themes (also from the notes: folk deities, sakas, fair calendar, painting schools), quizzes, drills, daily challenge, compare, then and now, one-page sheets, revision cards | `/atlas/...` |
| Telegram bot | Flashcards, MCQ quizzes, daily quiz with streaks, `/ask` (SAATHI), `/answer`, `/check` (answer marking), `/copy` (send an answer writing copy: choose today's question, a full answer sheet or an open test, send photos or a PDF, tap Send; it is made and sent on the website with the same rules, and checked copies come back as PDFs with marks and feedback), admin-defined commands | Telegram |
| Telegram channel | Daily current affairs magazine, quizzes, image cards | Set in Admin → Magazine settings |
| RAS Mains answer writing | Plans (daily answers, full paper checks, mentorship calls) bought with Razorpay, prices with GST. Renewal: buying a plan they already have adds it after the current one ends (so no days are lost; its checks and calls count from then), shown on the plan card; "Your plan" shows a Renew button for a plan ending within 7 days and the renewed plan's dates once bought, and a plan that ended within 30 days with nothing after it shows "Your plan has ended" with Renew. With a plan: daily answers to any questions (the day's posted questions, a book's or their own) up to the plan's daily number, where each question uses one answer: they pick the paper and subject, add a photo per question or a PDF of several, and choose for each file how many questions it holds or that it continues the answer before it (a posted question is always one); sending a full answer sheet from any test series with its paper and subject or "Whole paper" (uses one check, whatever its questions), photos or a PDF joined into one copy with its code (AW-001234) on every page, and "Your copies" with paper, subject, status, marks, feedback and the checked copy once a mentor approves it; a chat on each copy with its evaluator and the mentors, from sending until 14 days after it comes back (team replies also arrive on Telegram, with a count of unread ones on the copy); 1–5 stars and an optional comment on each checked copy, changeable for 7 days (with a linked Telegram, the checked PDF, marks, feedback and a daily question's model answer also arrive in the bot); copies can also be sent through the Telegram bot (`/copy`); each daily question's model answer (typed and/or a photo or PDF) under the question once they've sent their answer, and a "Model answers" list of the last 30 days' questions once each day has ended, answered or not; mentorship calls: ask for one with a topic, times that suit and a mobile number (uses one call), see the time and join link, cancel before a time is set (call given back), read the mentor's notes after; progress: copies checked, average score and its change over the last five, daily writing streak (India days), a chart of the score on each checked copy, and by subject: average score per paper and subject as bars, weakest first, with how many are checked and waiting, the change over the last three once there are five, what to practise next, and the subjects not practised yet; reminders on Telegram (with a linked Telegram): a morning note with the day's answers left and our questions, an evening nudge if no answer was sent, a reminder 6 hours before a test closes if the sheet isn't sent, and one 3 days before a plan ends unless it's already renewed (with any checks or calls still unused and a Renew button), each sent once, turned off on the page or with /reminders off in the bot; test series, bought on their own: each test's question paper from its opening time, sending the answer sheet by its deadline (30 minutes' grace for an upload started in time; no plan credit used), status, marks and feedback once approved, and after the deadline their rank and how many they're ahead of among checked sheets, the model answers and the discussion link; re-evaluation: once per checked copy (daily, full sheet or test), within 7 days of getting it back, with a reason; another mentor keeps or changes the marks with a reply and optionally a new checked PDF, shown under the copy and sent on Telegram; a coupon code under any buy button (the price after it shown before paying; one that takes the whole price starts the plan with no payment); "Your purchases" with a GST invoice PDF to download for each paid purchase, and an optional name, GSTIN and state to print on it | `/answer-writing` |
| Answer checking (staff) | Evaluators take sent copies from a queue (oldest first, late ones flagged after two days), check them in the browser (pen, highlighter, text notes in any language, ticks and crosses, eraser, undo, zoom; a stylus writes while a finger scrolls; marks are kept as a draft on the device and stay editable after saving, and saving uploads the checked PDF) or download them named by their code, check them in GoodNotes or Samsung Notes and upload the checked PDFs (several at once, matched by code), give marks and feedback and send them to a mentor. Above the feedback box, ready-made comments that fit the copy (its subject's first, then its paper's, then general; their own before the team's) add themselves on a new line in one tap; Manage lets anyone keep their own comments and mentors also change the team's, each for any paper or a chosen paper or subject. Mentors approve or send back with a note, see the team's current, waiting and done work with each member's average rating and the latest ratings with comments, and their own checking goes straight to the student. Each copy shows its paper and subject, and a copy of a student's own questions shows how many questions and which pages hold which (its total marks are entered, and it pays the daily rate per question). A Messages tab lists copies with a chat, unread first; the evaluator who holds a copy and every mentor can write to its student. Each staff member sees their own average rating. The cards of copies they can see (held, with a mentor, to approve, re-evaluation) open the student's progress, including by subject. A daily answer's card shows the question's model answer, when there is one, to check against. On a copy whose plan or test series includes it, the evaluator can run an AI pre-check: on a daily answer SAATHI reads the handwriting and suggests marks, criterion scores, strengths, missing points and improvements; on a full answer sheet or test sheet it reads every answer (with the test's question paper) and suggests marks per question with a comment and missing points, a total, strengths and what to improve (staff only; the mentor sees the AI's marks beside the evaluator's). When approving a copy whose plan includes the AI audit, a mentor can run it: SAATHI reads the checked PDF and reports how thoroughly it was checked (pages with comments, whether the marks fit the comments, up to four concerns) as "checking looks fine" or "look closely"; it judges the checking, never the student, and only mentors see it. Mentors answer re-evaluation requests in their own tab: the student's reason, the marks given, the answer and checked copy, then the marks after looking again, a reply and optionally a new checked PDF; a mentor who checked or approved the copy is asked to leave it to another, unless no other mentor is active. Mentors also take mentorship calls: set the time with a meeting link or a phone call, move or cancel it (the student gets the call back), and mark it done with notes or missed. Each staff member sees what they've earned, what's unpaid, and the payments made to them with the period, items, date and reference. With a linked Telegram, mentors get late-copy alerts listing copies not yet back with their students once they've waited the admin's hours (36 by default) and again past 48 hours (where each is: nobody has taken it, who is checking it, or waiting for approval), and an evaluator is told about the copies they hold, each copy flagged once at each stage | `/checking` |
| Account | Sign in with Google or a verified email; in Telegram, signed in by itself once Telegram is connected (or "Continue with Telegram"). Needed for paid features. "Delete my account" deletes it for good, keeping purchase records and invoices | `/account` |

Free study needs **no account**: progress is kept on the device. SAATHI's AI questions,
quizzes and answer checks need a free student account so anonymous visitors cannot spend
the app's AI budget. Inside the Telegram Mini App students can continue with their
Telegram account. Accounts (since 14 December 2026) also serve paid features such as RAS
Mains answer writing; one account works on the website and in Telegram.

## Features: admins

| Area | What it does |
| --- | --- |
| Home page | Banners, call to action, which features show or are locked; the RAS Bandhu hand-over switch (ADR-061); "Shrink old images" for flashcard and MCQ images uploaded before uploads were made smaller (ADR-062) |
| Flashcards, MCQ tests, MCQ practice | Create and edit content |
| Card studio | Build decks from several books: proofread, split, export to the app |
| Rajasthan atlas | Places, facts, layers, district overviews, reports from students; import a subject's notes (English + Hindi files from the extraction project) |
| SAATHI | Knowledge base it answers from; model answers for Mains |
| Current affairs | Daily, monthly and custom bilingual magazines; collection from news sites; News in brief (one-line stories for routine news); Words in the News (exam-style example sentences, posted to one or more Telegram channels by language) and GK image cards; scheme register |
| Syllabus and exam papers | Official syllabi; RPSC/RSSB past papers with answer keys, as a question bank exported to the app |
| Telegram bot | Broadcasts, commands, auto-replies, stats, users, webhook connection; a photo or file is sent from storage once and as Telegram's own copy after that (ADR-062) |
| Mains answer writing | Daily questions on a month calendar (days with questions in green, days ahead with none in amber, a warning listing the next 7 days that have none; tapping a day shows its questions and adds new ones to it) or as a three-week list; pasting up to 60 typed questions at once, a blank line between them, placed one or more to a day from a chosen date and either skipping days that already have questions or adding after them, with the marks, word limit and plans for all and a preview of which day each goes to; copying a question (its text, file, marks and plans, not its model answer) to other days; Telegram reminders (on or off, morning and evening times in India time, how many went out in the last week and how many students turned them off), under Questions; papers and subjects that students pick from (add, rename, reorder, hide, delete; a starting RAS Mains list is added by the migration), under Questions; Overview: work waiting (copies waiting, being checked, with a mentor, late, checked this week, median time to check and share back within 48 hours over 30 days, re-evaluations, calls to set, tests open), this month's sales (paid, against the same days last month, number of sales, free coupon sales and refunds, students with an active plan, new students), money paid each day for 30 days as a chart with a table view, best sellers, and each active checker's work and average rating; questions for each day (typed, or a photo or PDF) for chosen plans, each with an optional model answer (typed and/or a photo or PDF); every copy sent, by status, each opening its student's progress (including by subject); plans (price, validity, answers a day, full paper checks, calls, AI options, on sale); test series: name, price, access days, on sale, AI pre-check, AI audit, give a series by hand, and tests (title, total marks, opening time and deadline on India time, instructions, question paper and model answer PDFs, discussion link) with how many sheets were sent and checked and the average; sales: renewals (renewals in the last 30 days, plans ending within 7 days not renewed, and students whose plan ended in the last 30 days with no plan now); give a plan by hand (it starts after the student's current copy of that plan), record refunds made in Razorpay, download any paid sale's invoice, with each sale's coupon and invoice number (series sales show here too); copies: re-evaluation requests, waiting and answered, with the reason, outcome, reply and mentor; coupons & invoices: coupon codes (percent or rupees off, for chosen plans and series or all, optional dates, total uses and once per student, switch off) and the business details printed on invoices (legal name, GSTIN, address, state, contact, SAC, GST rate, invoice number prefix); staff: add evaluators and mentors by email or Telegram, pay per daily answer (per question), per full paper and (mentors) per call, their work, students' average rating, earnings, mark someone's whole unpaid total paid; ready-made feedback: the team's comments, each for any paper or a chosen paper or subject (add, edit, delete); late-copy alerts (on or off, hours before the first alert, copies waiting now and late, alerts in the last 7 days, mentors with no Telegram linked); pay staff for a period (last month, this month, its halves or any dates): what each person earned in it and hasn't been paid, pick who to pay, download the amounts and every copy and call as CSV, mark them paid with a UPI or bank reference, a note when older earnings are still unpaid, and past payouts with each one's CSV to download again; calls: every mentorship call by status |
| System | AI usage and cost |

## Out of scope for the website

- Once RAS Bandhu (rasbandhu.com) launches, RAS Mains answer writing, SAATHI, the checking
  portal and student accounts move there. The admin turns on the hand-over in Admin → Home
  (ADR-061); until then they stay here.

- Paid study content: it lives in the Android app. The website sells only mentor services
  (RAS Mains answer writing, ADR-031).
- An iOS app (the homepage says "coming soon").

**Owner:** confirm, and add anything else that should not be built.

## Success criteria

A student can, without signing in:

1. Open the homepage and finish the 5-card demo.
2. Study a flashcard deck and see a summary.
3. Take a timed MCQ test and see the result with explanations.
4. Explore the atlas and play a map quiz.
5. Reach the Play Store from every completion screen.

With a free account, a student can ask SAATHI a question and get an answer with sources,
make a quiz from it, check a Mains answer, or receive a clear "not in my material".

In Telegram, a student can start the bot, take a 5-question quiz and ask `/ask`. In the
mini app, Continue with Telegram signs them in for SAATHI.

**Owner:** add business measures, e.g. app installs from the website, bot users, channel
subscribers, daily SAATHI questions.
