<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Read README.md and the docs/ folder (PRD, ARCHITECTURE, DESIGN, SECURITY, DECISIONS) before changing the project, and update them in the same change when behaviour, structure or a decision changes; docs describing an app that no longer exists mislead the next session.
- When changing a journey covered by e2e/tests (homepage and demo, flashcard session, MCQ test and result, deck pages, sitemap), update its test and e2e/mock-supabase.mjs sample data in the same change, so the Browser tests check stays meaningful rather than being loosened to pass.
- A migration added to supabase/migrations outside Lovable is not applied automatically; the owner runs it by hand in Lovable's SQL editor after merging. Make it safe to re-run, make the code work before it runs, and say in the PR that it must be run.
- Every admin server function's admin check must call requireAdminMfa (src/lib/admin-mfa.server.ts), as all assertAdmin copies do; it refuses password-only sessions once an admin has an authenticator, matching has_role in the database.
- Keep the homepage flashcard demo read-only and source its randomized cards through a public server function, because demo ratings must never alter study history.
- Public catalog reads require the parent's is_public flag, and question reads require a matching public parent; keep separate admin reads so unpublished content stays manageable.
- Keep study image buckets private with admin-only direct reads; students and the homepage demo receive signed image URLs through existing server flows.
- Restrict direct SAATHI source reads to admins through the protected role check; preserve student questions and citations through the existing server-side search flow.
- Require a verified student session before every SAATHI AI call (ask, quiz and answer check); raw streaming routes validate the Bearer token themselves, while server functions use requireSupabaseAuth.
- Store homepage feature visibility independently from feature locks in home_settings; hiding changes homepage discovery only and preserves existing access behavior.
- Reuse AppDownloadPopup with optional copy and continuation props for the homepage demo; preserve existing feature defaults so their completion flows stay unchanged.
- Keep Telegram repaint workarounds free of transforms on html/body; transformed portal ancestors break viewport positioning for fixed dialogs.
- Route every Play Store link through src/lib/app-promo.ts (playStoreUrl/openPlayStore) so installs keep their referrer tags and open correctly inside Telegram; gate download popups with shouldShowAppPrompt so they appear at most once a day.
- Run Telegram Mains answers as bounded EdgeRuntime.waitUntil jobs after an immediate acknowledgment; suppress aborted-job delivery so slow AI calls cannot hold the webhook open or send late duplicate replies.
- Telegram /check reuses the website's shared answer examiner, validates private-chat submissions before claiming a session, and counts only delivered feedback; this keeps text/photo marking consistent and duplicate taps harmless.
- Keep each AI prompt's first system message identical across calls (no dates, ids or per-item notes); put per-call notes in a later system message or the user message, so saathi-core's prompt caching hits and ai_usage shows the saving.
- Judge a news collection stuck only from its progress fingerprint across ticks (src/lib/ca-run-health.ts, state in bot_settings ca_runhealth:<run>), with a threshold longer than the PDF-parsing timeout, so slow PDFs and fast admin-page ticks never raise false alarms.
- Install `xlsx` only from the pinned SheetJS CDN tarball, not the stale npm release; current SheetJS builds are distributed through that CDN.
