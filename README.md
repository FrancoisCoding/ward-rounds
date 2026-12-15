# Ward Rounds

Ward Rounds turns nursing and medical course material into replayable quizzes and vocabulary
flashcards. Play the sample ward or sign in to organize exam materials, track progress, and
plan your study. Explore shared quizzes in Discovery.

## Run locally

```bash
npm ci
npm run dev
```

Open [Ward Rounds](http://localhost:3000) and choose **Play sample ward**.

## Refresh captured loading layouts

Discovery guest/member search and featured views, study overview, materials, source review,
quiz builders/history, owner quiz details/publication,
vocabulary builders/deck grids, completed vocabulary review, and progress/study-plan regions use
Boneyard geometry captured from their actual presentation components.
Generated SVG placeholders are available in server HTML, with responsive frames for both sidebar
states. The neutral route fallback stays visible while Next resolves the session and streamed page.
Same-course background refreshes retain verified content. Other page layouts remain tracked in
[the loading and walkthrough spec](docs/page-matched-loading-and-guided-study-spec.md).

Start an explicitly enabled, loopback-only capture server in one PowerShell terminal:

```powershell
$env:WARD_ROUNDS_SKELETON_CAPTURE = '1'
npm run dev -- --hostname 127.0.0.1 --port 3141
```

In another terminal, run `npm run skeleton:capture`, then `npm run skeleton:check`. The capture command
opens a fresh browser against synthetic local fixtures, visits only the named capture pages, and
writes geometry plus source fingerprints. It does not use a signed-in browser or create study work.
Recapture after the presentation or shared styles change. Keep the capture
flag unset on hosted deployments; the fixture route otherwise returns not found.

Private activity detail responses include `X-Ward-Activity-Kind` and `X-Ward-Activity-Status`
after ownership checks. Completed vocabulary metadata selects the captured review/card-list
layout while its JSON body downloads. Unknown, queued, scenario, and failed responses retain a
neutral loader. These headers contain no course, card, source, or answer text; response bodies
remain schema-validated, and JSON replies enforce `Cache-Control: private, no-store`.


## Set up the private pilot

1. Copy the variable names from [.env.example](.env.example) into `.env`.
   Set `SUPABASE_PROJECT_URL` and `SUPABASE_PUBLISHABLE_KEY` for the application.
2. Apply the [migrations](supabase/migrations) using your Supabase migration workflow.
   For a fresh pilot database, set `SUPABASE_DIRECT_CONNECT_STRING` and run `npm run db:migrate`.
   On a database that already has manually applied migrations, continue through the same migration
   workflow so an applied migration is not run twice.
3. Keep public sign-ups disabled for the pilot. Create or invite pilot users through Supabase.
   Enable email and password and the Google provider for the sign-in methods you want.
   Google users should use the same email as their provisioned account. In Google Cloud,
   register the Supabase redirect URI from the Google provider settings
   (`https://<project-ref>.supabase.co/auth/v1/callback`).
   Add your app's exact `/auth/callback` URL to the Supabase Auth redirect allowlist.
   For local development this is `http://localhost:3000/auth/callback`. If your host needs a
   fixed public origin, set `WARD_ROUNDS_SITE_URL` to that origin.
4. Open **Study library**, create a set for an exam, and add files or paste notes.

Session refresh runs in `proxy.ts` before Supabase-backed pages render. Refreshed cookies
are passed to both the page and browser with private, non-cacheable responses. Expired valid
sessions stay signed in; revoked sessions return to sign-in without a server error. Route
handlers still persist sign-in, callback, and sign-out cookies.

Signed-in Study library and Discovery pages show your account menu at the sidebar bottom, including
in the collapsed sidebar and phone drawer. A validated Google image appears when available;
initials remain available when the image is missing or fails. Use this menu to sign out. Profile
editing and account settings remain deferred. Navigation uses route and content skeletons,
including session/layout waits, with explicit retry controls after load failures. Shared controls
use the existing paper, forest, and mint palette with keyboard focus and touch targets.

Each file can be up to 50 MB. Files upload directly to private Supabase Storage in resumable
chunks. The browser shows upload progress before processing the original file. Extracted text
keeps slide or page references. For scans, photos, and handwritten material, paste a transcript
as notes to include that content in a quiz. The database password is for administrative access.

## Upload material and manage generation

Choose or drop one study file at a time, up to 50 MB. The selected file stays available after an
error; **Retry upload** reuses the same request and resumes the transfer or processes the stored
file. Upload percentages reflect actual transfer progress. Source processing remains indeterminate.

Quiz history shows saved generation states and expandable request details. Use each row's action
menu to retry, cancel, or delete a quiz. Deletion requires confirmation. Retry retains the original
sources and difficulty, and generation status recovers after reloading or returning later.

## Generate quizzes

Set `GEMINI_API_KEY` on the web server. The app dispatches queued work after responding, so
students can leave the study library while Gemini is working. Reopening the library can
recover queued work after an interruption. Set `GEMINI_MODEL` to override the default Flash model.
When the default Flash model has a temporary error or produces no verified questions, the
worker retries with Gemini Flash-Lite and more concise rationales.
To use a separate queue worker, set `QUIZ_RUNNER=standalone` on the web server and keep
`npm run worker` running in a separate process with the same database and Gemini settings.
On hosts without access to the direct database address, set `QUIZ_WORKER_DATABASE_URL` to the
project's **session** pooler connection string. This value can also be used by `db:migrate`.
Remote database connections use verified TLS. Hosted Supabase endpoints use the
[Supabase public root CA][ca].
Set `SUPABASE_DATABASE_CA` to the project's server CA PEM with escaped newlines if your
configuration uses a different certificate. Keep database connection strings server-side.

Select the sources and a difficulty in **Study library**, then choose **Generate quiz**.
The generation spinner stays visible while the quiz is queued or processing. A generation can
use extracted text from up to 24 selected sources.
Long decks target roughly one question for every two readable slides or pages, up to 80 total.
If the first draft falls short, Gemini makes a second pass over groups that need more questions.
Each question needs a verified citation, and the quiz preview flags missing coverage.
Use **Retry generation** on a failed job to reuse its original sources and difficulty.
The quiz review includes questions, citations, instructor wording, objective coverage, and gaps.
Use **Cancel generation** on queued or running work. **Delete quiz** permanently removes the
quiz and its saved attempts and scores.
A single worker iteration is available with `npm run worker -- --once`.

## Review source evidence

References show the source name and page, slide, or notes label first. Open **Show source excerpt**
to inspect the evidence. Recognized encoding artifacts can be repaired for display; unreadable
excerpts show a source-review message. Source pages preserve access to stored extracted text and
the original file.

New quiz and vocabulary generation excludes sections flagged by text-quality checks. Readable
sections still contribute, and coverage messages identify skipped material. If no reliable text
remains, add a readable transcript before generating. These checks do not rewrite saved questions,
answer keys, grades, uploaded files, or stored extracts.

## Play and resume wards

Choose **Play wards** on a finished quiz to enter solo play. Each ward has two to five questions
in source order. A ward can combine topics to keep questions together. Previously saved attempts
remain available. Reach 80% accuracy on scored questions to
unlock the next ward. The count-up timer and answers persist across devices. Correct selections
earn up to 100 speed points in addition to 100 accuracy points. Review the scoreboard after a ward
to compare total points with past attempts. Short responses use an unscored rubric review.
Saved play uses a server-side database connection and scores answers locally. Gemini generates
quizzes. New quizzes mix multiple choice, select-all, dropdown cloze, bow tie, and paired
medication category/use questions at every reasoning level. New medium and hard quizzes include
complete three-stage patient cases when sources support them: priority action, diagnosis, and continued care. Chart updates appear in
order; case marks, explanations, and result sounds wait until all three responses are saved. Easy
quizzes retain standalone items. Unsupported cases produce a source-coverage warning rather than
fabricated stages. Legacy linked quizzes keep their saved feedback behavior. Partial credit contributes to
accuracy, and fully correct timed answers can earn speed points. See [solo scoring and future multiplayer](docs/solo-scoreboard-and-multiplayer.md).

Completed wards, public quizzes, and the sample list every available saved answer, including
correct ones. Expand a question to review your response, its original answer key, rationale,
study tip, and partial-credit detail. Private review includes source references and highlights.
Saved grades stay unchanged after later quiz edits; ungraded short responses remain self-review.

## Saved scores and counts

Gameplay shows one large **Points** total beside the question on desktop and above it on smaller
screens. Results retain accuracy percentage, saved points, and detailed answer review. The total
uses the current run's scoring mode; sample play, unscored reviews, and historical runs without a
saved total do not receive fabricated points.

NumberFlow animates saved points, disclosed streaks, recall counts, and quiz likes. Values change
only from saved responses. Restored totals display immediately; timers stay plain and accurate.
Full, Reduced, and Off control the internal number animations, and assistive technology receives
one formatted value rather than rolling digits. Patient-case marks remain hidden until the
required stages finish.

## Motion and quiz feedback

Use **Motion** in navigation or gameplay to choose **Full**, **Reduced**, or **Off**. The initial
mode follows your device preference; an explicit choice is remembered on this device. **Use
device preference** restores automatic selection. Audio mute, volume, and ticking remain separate.

Full motion includes bounded entrance/loading traces, saved-result point accents, and
explanation emphasis. Answer feedback and results do not use heartbeat decorations. Reduced and Off keep all questions, explanations, and controls available.
Questions remain immediately answerable; decoration never delays the server timer or progression.
Patient-case rewards and streak changes appear only after the complete case is submitted.

Feedback connects authored patient context, the saved decision and partial-credit breakdown,
and the source-backed rationale. **Replay explanation** repeats visual emphasis without changing
scores, timers, audio, or highlight drafts. Personal improvement is shown only when an earlier
matching scoring revision and timing mode is available. See [medical motion](docs/medical-motion.md).

## Study navigation

The signed-in sidebar separates Overview, Materials, Quizzes, Vocabulary, Progress, and Discovery.
Choose a study set once and keep that context across destinations. Materials and Quizzes have
addressable `view` URLs; older `/study?setId=...` bookmarks still open that set's materials.
The navigation collapses on desktop and opens as a keyboard-accessible drawer on smaller screens.
Overview shows real study-plan recommendations, and unavailable courses show an error rather
than silently switching to another course. Discovery remains available without signing in.

## Comparable practice history

Open **Progress** to inspect 7-, 30-, or 90-day histories for a saved quiz and ward. The charts
separate accuracy from game points and keep quiz revisions, question ranges, timing, and scoring
rules apart. The default is the current revision with Timed explicitly selected; switch to
Untimed or a historical revision to inspect those results separately. URL filters survive reloads.

History includes the full requested window, not just recent scoreboard pages. Only completed,
scored attempts appear. Missing days are not zeroes, one result is not a trend, and earlier
accuracy-only attempts show no invented game points. Use keyboard/touch inspection or **View
results table** for exact values and completion times in your local timezone. Vocabulary recall
ratings remain separate. Apply the progress-history index through the existing migration command.

## Review and plan your study

Use **Rename** in Study materials to change a source title and keep its existing citations.
Open a citation to review that page, slide, or note. Source review can open the original PDF at
the cited page, enlarge uploaded images, and show supported pictures embedded in PowerPoint slides.
The first diagram request indexes the source deck in the private database. Later requests read
only the requested image. Apply the database migrations before deploying this change.
Highlights are saved to your account when you select or copy an excerpt from a question's rationale.

Turn off the timer before starting a ward to practice without speed points. You can also pause
and resume the timer on a scored question. Saved attempts keep
their choice order when resumed. After a miss, you can practice selected questions again or queue
an adaptive rematch with new cases grounded in the same sources.

Open **Progress & study plan** from a study set to see recent results by topic and skill. Add an
exam date to schedule review tasks. The plan updates as you complete more wards.

## Patient scenarios and vocabulary

Open **Vocabulary** from a study set to generate a private deck from the selected materials.
Apply the database migrations before deploying. Generation saves each verified source batch;
interrupted work can resume, and failed batches are disclosed in **Source coverage and gaps**.
The default Gemini alias retries with the lightweight fallback model when necessary.

Patient cases now generate inside medium and hard quizzes. Existing standalone scenario
collections remain available under **Study history → Earlier patient scenarios**, including
resume, replay, and recovery of existing queued work. New standalone scenario generation is
retired; no saved collections or attempts are converted or deleted.

Vocabulary supports term-to-definition, reverse recall, and fill-in-the-blank cards. Click, tap,
or use Enter/Space on the large card to reveal its answer, then rate it **Again**, **Hard**, **Good**, or **Easy**. The pinned FSRS scheduler runs on
the server; Gemini is not used for review or grading. Daily preferences default to 20 new cards
across decks, with due reviews still available. Related card variants are spaced until the next
study day. The saved timezone defines daily boundaries, and progress is shared across devices.

The entire prompt list is visible beneath the review card. Select a prompt for an ungraded
preview, then return to the preserved scheduled review. Previewing does not change due dates,
reveal tokens, daily allowances, sibling spacing, or review events. Answers load only on reveal.
Compact counts beneath the card retain due, new-available, and reviewed-today meanings.

Use **Deck options** for export, continuation generation, coverage, preferences, metadata, and
**Manage cards** to edit, suspend, or delete vocabulary content. Correcting tested content resets
its cards to new while preserving versioned review events. Tags and deck metadata retain
schedules. **Generate remaining concepts** starts another deck from the original materials
without replacing existing edits. Self-ratings remain separate from objective quiz accuracy.

**Export for Anki** downloads Basic and Cloze UTF-8 text files and an import guide in a ZIP.
Reverse cards use independent Basic prompts. Anki schedules and Ward Rounds schedules do not
synchronize. Identical reimports can update notes; changing a prompt may create another note.
The export was verified with Anki 26.9.5's import engine, including Unicode and cloze handling.
See the [activity specification](docs/patient-scenarios-and-vocabulary-spec.md) for historical
contracts and [issue #35](https://github.com/FrancoisCoding/ward-rounds/issues/35) for the current
integrated-case and flashcard experience.

The activity tables deny direct anonymous and authenticated database access. Server operations
scope every request to the authenticated owner. A schema rollback is provided separately in
`supabase/rollbacks`; it removes activity data and must only be used with a compatible application
rollback and a database backup. It does not remove ordinary quizzes or their history.

## Game audio

Saved wards, public quizzes, and the sample include quiet original music and answer feedback
sounds. Use the labeled mute button, volume slider, and optional **Timer ticking** control to
adjust playback. Preferences stay on the current device. Audio starts after a play gesture,
stops when you leave, and never blocks answering when playback is unavailable.
See [game audio](docs/game-audio.md) for asset provenance and verification limits.

## Report and moderate public content

Use **Report quiz** or **Report comment** to send a private report. Choose a reason and describe
what needs review. Failed submissions preserve your draft. Reports are limited to 20 per account
or anonymous browser session per hour.

Assigned moderators can open **Moderation queue** from Study library, or visit `/moderation`.
Privacy and private-material reports appear first. Review the reported publication, record a
moderation note, and dismiss the report, remove the comment, or take the quiz down. Takedowns
end public access and public runs, and hold republishing until a moderator releases the hold.
Releasing a hold allows its creator to publish again; it does not restore public access itself.
Apply the database migrations before deploying. Assign moderator membership only through the
private `quiz_moderators` database table after verifying the account's identity.

## Trust Center

The shared footer links to `/trust` and the Privacy Policy, Terms and Conditions, Cookies and
Device Storage, Contact Us, Acceptable Use, and Inclusion and Accessibility pages. The public
sitemap includes these resources. Copyright uses the current year and FrancoisCoding.
Support and private reporting contact: `francoiscoding@yahoo.com`.
The [policy review document](docs/trust-center-policy-draft.md) records the approved copy.
Changes to policy wording require owner approval before publication.

## Verify

```bash
npm run quality
npm run typecheck
npm run test:unit
npm run test:db
npx playwright install chromium
npm run test:e2e
```

Tests are grouped by what they protect:

| Folder | Covers |
| --- | --- |
| `tests/unit` | Grading, scoring, medication rules, response validation |
| `tests/db` | Migrations, owner access, saved play, workers |
| `tests/e2e/auth` | Sign-in, session refresh, sign-out |
| `tests/e2e/library` | Study sets, uploads, sources, quiz generation |
| `tests/e2e/play` | Saved wards, public play, the sample, audio failure |
| `tests/e2e/study` | Vocabulary, cases, overview, progress |
| `tests/e2e/community` | Discovery, comments, likes, leaderboards, reports |
| `tests/e2e/shell` | Home, navigation, policies, metadata, phone layout |

Run one area with `npx playwright test --project=play` after `npm run build`. Browser tests run on
desktop; tests tagged `@phone` also run on a phone viewport. Set `WARD_ROUNDS_TEST_DEV=1` to use
the development server instead of a build. Add a test when a failure would cost a student data,
access, a correct grade, or privacy.

`npm run skeleton:check` reports whether loading skeletons are out of date. It is not part of
`quality`; recapture when a loading screen visibly drifts. See [the pilot specification](SPEC.md)
for the full scope and build order.

[ca]: https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt

## Discovery cards and like totals

Search results and Featured cards are single links to quiz details and show total active likes,
including zero. Like and unlike controls stay on details. Weekly/monthly Featured ranking still
uses qualifying completions and same-window likes; displayed totals do not change ranking.
The additive `202612030001_discovery_like_totals.sql` migration updates public listing functions
without exposing liker identities. Its rollback restores prior functions and must accompany an
application rollback because the current listing contract requires totals.

## Product design review

The isolated [product design preview](docs/product-design-preview.md) is available at
`/design-preview`, with the proposed dashboard at `/design-preview?screen=workspace`.
Its study sets, tasks, and history are explicitly example data. The owner approved this design
before the production rollout described in
[spec #45](https://github.com/FrancoisCoding/ward-rounds/issues/45).
The application now includes sidebar navigation, a saved-work overview, resumable task rows,
animated saved numbers, comparable practice history, and focused quiz navigation. Overview
resumes an exact saved attempt or recommends due vocabulary before creating new work. Active
quizzes keep exit, motion, mute, and sound options reachable; results restore browsing controls.
These presentation changes preserve saved study records and review schedules.


Quiz and Vocabulary builders show selected material titles and let you change sources directly.
The selection is shared with Materials. Generation waits for pending or failed selection changes
to be resolved; a queued job retains its original sources. See the
[delivery record](docs/quiz-builders-and-playback-reliability-validation.md) for scope and validation.
