# Page-matched loading and guided study workflows

Status: implementation in progress. Vocabulary choices and generation-row cleanup implemented;
Boneyard loading covers overview, materials, source review, quiz builders/history,
owner quiz details/publication, vocabulary builders/deck grids,
completed vocabulary review with its card list, progress/history/study-plan regions,
and guest/member Discovery featured/search views.
Other page layouts and the persisted walkthrough remain.

Tracking issue: [Spec #61](https://github.com/FrancoisCoding/ward-rounds/issues/61).

## Problem Statement

Loading screens use repeated generic blocks that do not resemble the page students are opening.
Students cannot anticipate where a deck, quiz, source, or study panel will appear when data arrives.
Vocabulary card-type controls run together, and the local Quizzes button duplicates navigation.
Generation rows expose technical details that distract from the student's task, including a broken
expanded-state symbol. New users also need a brief introduction to the study workflow without
being forced through a long tutorial or creating data just to complete it.

## Solution

Use Boneyard to derive responsive skeletons from the real presentation layouts. Present vocabulary
card types as distinct selectable tiles, simplify generation status and actions, and offer a short
optional introduction with contextual ward and publishing tips. Preserve source grounding, quiz
grading, card scheduling, privacy, and the current forest/paper/mint design.

## User Stories

1. As a student, I want a loading layout that resembles the destination, so that I understand what
  is opening.
2. As a phone user, I want skeletons to follow the mobile layout, so that loading does not resemble
  a desktop page squeezed into my screen.
3. As a returning student, I want same-context background refreshes to retain useful content, so
  that the screen does not repeatedly flash placeholders.
4. As a student switching accounts or study sets, I want a fresh loading state, so that another
  context's content never appears as my own.
5. As a keyboard user, I want placeholders to be noninteractive, so that I cannot accidentally
  submit a placeholder control.
6. As a screen reader user, I want a concise loading announcement, so that placeholder text and fake
  numbers are not read as real information.
7. As a motion-sensitive student, I want skeleton effects to follow my preferences, so that loading
  remains comfortable.
8. As a student, I want useful recovery when loading fails, so that a skeleton never becomes a dead
  end.
9. As a vocabulary learner, I want visually distinct card-type choices, so that I can understand
  each format before generating a deck.
10. As a vocabulary learner, I want a short example of each card type, so that I know what I will
  practice.
11. As a vocabulary learner, I want to select multiple card types, so that I can combine recognition
  and recall practice.
12. As a new vocabulary learner, I want Term â†’ definition selected initially, so that I can build
  a useful deck without configuring everything.
13. As a vocabulary learner, I want the redundant local Quizzes button removed, so that the deck
  screen stays focused.
14. As a student, I want selected materials to remain clear beside vocabulary generation, so that I
  know what will inform my cards.
15. As a student waiting for a quiz, I want a clear queued/building status, so that I know whether
  work is progressing.
16. As a student, I want to cancel an active job or retry a failed one, so that I can recover
  without understanding request IDs.
17. As a student reporting a failure, I want to copy support details deliberately, so that support
  can investigate without cluttering the normal screen.
18. As a student, I want readable disclosure and action icons, so that broken symbols do not make
  the app feel unreliable.
19. As a new user, I want an optional short welcome tour, so that I can find the important features
  quickly.
20. As a new user, I want the tour to explain Overview, Materials, Quizzes, Vocabulary, and
  Discovery, so that I understand the overall workflow.
21. As a learner with a ready quiz, I want a brief ward tip before play, so that I understand how to
  start and review practice.
22. As a quiz creator, I want a publishing tip when the relevant controls are available, so that I
  can share deliberately after reviewing my quiz.
23. As a student, I want a tour that never generates, starts, or publishes work automatically, so
  that guidance cannot spend credits or change my content.
24. As a busy student, I want Back, Next, and Skip, so that I control the pace and can leave
  immediately.
25. As a returning user, I want completed/skipped progress remembered across devices, so that I am
  not repeatedly invited.
26. As an existing user, I want to start the tour from Help, so that I can learn a feature without
  receiving a new-user interruption.
27. As a phone or keyboard user, I want accessible highlights and controls, so that the tour works
  with the navigation available on my device.
28. As a student in an active ward, I want guidance to leave my timed answer flow alone, so that a
  tutorial cannot distract me or affect points.
29. As a student with an empty library, I want the introduction to work without invented courses or
  quizzes, so that I can learn before uploading material.
30. As an account holder, I want onboarding progress to be private, so that another account cannot
  read or change my preferences.

## Implementation Decisions

### Boneyard and accurate loading

- Use the explicitly selected `boneyard-js` package; version 1.10.0 is installed and recorded in
  the dependency lockfile. Import its React integration without pulling capture/Playwright tooling
  into the browser application.
- Generate named responsive bone artifacts from the actual presentation components and synthetic
  fixtures. Loading previews must not use an unrelated second page design. Extract presentation
  boundaries only where needed to reuse the final layout without mounting generation, grading,
  upload, review, or publication controllers.
- Capture phone, tablet, and desktop layouts at approximately 390, 768, and 1440 pixels; also
  validate 320-pixel screens, intermediate widths, and expanded/collapsed sidebar layouts. Match
  the capture's viewport-based breakpoint selection when using the authenticated application shell.
- Pre-generated bones or equivalent registered data must be available for initial server rendering.
  The first visible loading frame must reserve the destination's major regions rather than waiting
  for client measurement. Keep a useful safe fallback for unavailable or invalid bone artifacts.
- Maintain separate layout identities where the final compositions differ: library/overview,
  materials, quiz builder/history, vocabulary builder/deck grid, vocabulary review card and card
  list, source review, quiz details/publication, progress/history, Discovery, and public quiz
  detail/social panels. Existing moderation and scoreboard loading regions remain covered.
- While session identity is unknown, show only a neutral common frame. Once the authenticated or
  signed-out branch is known, use that branch's composition without displaying cached identity,
  course names, or another account's records.
- Preserve the heartbeat loading screen before actual quiz play. This request improves the other
  generic skeletons rather than replacing that agreed game-loading treatment.
- Match headers, toolbars, cards, columns, primary controls, and major content dimensions.
  Unknown final text length and result counts cannot be predicted exactly; use representative
  neutral content and realistic row counts. Do not fabricate visible study results to achieve a
  visual match.
- Use the existing palette and Full/Reduced/Off motion preferences. Skeleton shapes must be
  hidden from assistive technology and keyboard input; announce a concise loading status.
  Placeholder links, fields, and action buttons must not receive focus or perform actions.
- Show a skeleton for initial loads or changed data identity. During same-account/same-context
  background refresh, retain confirmed content and use a restrained progress indicator. Preserve
  draft edits, card reveal/rating state, source selection, and active quiz state.
- Capture layouts only against isolated local fixtures. Generated artifacts may contain neutral
  fixture presentation data and geometry, never real uploads, patient content, citations, answer
  keys, student records, session cookies, or credentials. Do not capture using a real signed-in
  production browser, and do not trigger Gemini or state-changing requests during capture.
- Make capture repeatable after layout changes and check its output in the existing verification
  workflow. Keep first-render, error/retry, privacy, and no-footer-dominated-empty-content behavior
  from the completed loading specification.

Boneyard documents fixture-based capture and pre-generated first-render data in its
[SSR guide](https://boneyard.vercel.app/ssr), responsive capture options in its
[CLI guide](https://boneyard.vercel.app/cli), and
[configuration reference](https://boneyard.vercel.app/config). These are integration inputs;
the implementation must verify the installed package's behavior in this app.

### Vocabulary card-type choices

- Replace the cramped checkbox row with three selectable tiles. Keep the exact concepts:
  Term â†’ definition, Definition â†’ term, and Fill in the blank.
- Each tile has a clear title, one short explanation, a simple prompt/answer preview, and an obvious
  selected state. Use neutral examples rather than importing private deck data for a preview.
- Keep Term â†’ definition selected by default. Preserve multi-selection and require at least one
  selected type before generation. Clicking the tile label and keyboard checkbox interaction must
  produce the same selection.
- Stack tiles on phones and use a readable grid on larger screens. Keep labels separated and
  readable, with at least 44-pixel interaction targets, visible focus, and WCAG AA contrast.
- Keep selected materials, source-change controls, eligibility checks, and generation errors
  available. Preserve existing grounded-card generation, unsupported-cloze handling, scheduling,
  deck editing, and Anki export behavior.
- Remove the local Quizzes button from the vocabulary deck screen. Keep the shared sidebar Quizzes
  destination and existing functional legacy scenario-history access.

### Minimal quiz-generation status

- Remove the Generation details disclosure from quiz task rows, including its plus/minus
  pseudo-element styling and raw Last updated (UTC) / Request ID presentation.
- Queued and building rows show a concise status and subtle loading indicator. A single short
  helper sentence may say that the quiz will be saved here and the student can return later.
  Do not invent a percentage, processing stage, completion time, or changing progress.
- Retain meaningful Ready, Generation failed, and Cancelled states. Keep Open quiz/Play available
  when ready and preserve current confirmation and focus behavior for cancellation and deletion.
- Failed generation shows an actionable, sanitized error and Retry where eligible. Retrying keeps
  the existing request identity, original sources, difficulty, and idempotency rules.
- Offer Copy support details only for failures, inside the contextual action menu. Include the job
  identifier, status, difficulty, last-update time, and safe failure context needed for diagnosis.
  Exclude credentials, raw instructor material, model prompts, tokens, and patient information.
- Copying requires an explicit click. Use Sonner for success/failure feedback and provide a
  keyboard-accessible manual-copy fallback when clipboard access is unavailable.
- Polling must not repeatedly announce unchanged status or reset a student's position. Changes to
  this UI must not alter queue recovery, cancellation, retry, ownership, or worker behavior.
- Replace any needed expand/collapse affordance with the existing icon/component conventions.
  Do not append hand-encoded text symbols to generation controls. Preserve unrelated source and
  reference disclosures.

### Short optional onboarding

- Offer a small welcome invitation to eligible new users after their signed-in layout is ready.
  Present Start tour and Skip/Not now; do not force the tour to open.
- Determine initial eligibility from known account-owned study activity, including existing study
  sets, generated activities, or saved signed-in attempts. Users with prior activity are existing
  users and receive no automatic invitation. Do not infer identity from anonymous browsing.
- Run a five-step introduction in approximately 45â€“60 seconds: Overview â†’ Materials â†’ Quizzes
â†’
  Vocabulary â†’ Discovery. Keep each step to a short title and one or two concise sentences.
- The introduction may run from Overview by spotlighting stable shared navigation. It must work
  with an empty library, without navigating into unavailable source-dependent pages or creating
  fake materials. Existing users can launch it explicitly from Help.
- Explain the essential purpose of each destination: next study actions/progress; adding and
  selecting material; generating/reviewing quizzes; building/flipping/rating vocabulary; finding
  and opening shared public quizzes.
- Include Back, Next, Skip, a current-step indicator, and a clear finish action. Add Replay
  walkthrough to a compact Help entry in the sidebar/support area. Do not add a settings or
  profile feature merely to host the replay action.
- Show two additional brief contextual tips only when their targets exist: one at a ready quiz's
  ward map before play, and one on an owner's quiz details/publication entry point. Explain how to
  start a ward, answer and review results, and how to review a quiz before choosing to publish it.
- Do not show guidance during a running timed question. Never create an attempt, generate a deck
  or quiz, advance/unlock a ward, submit an answer, or publish/change visibility automatically.
  Publishing permissions and review confirmations remain explicit user actions.
- Persist invitation status, main-tour progress, and contextual-tip dismissal per account and
  walkthrough version on the server. Track unseen, in-progress, completed, and skipped states,
  with the current main step and separately seen/dismissed tips.
- Not now/Skip suppresses future automatic invitations for that version. An interrupted in-progress
  tour can be continued deliberately, without reopening over ongoing work. Replay remains available
  after completion or skipping.
- Protect stored progress with existing authentication and owner-only database policies. Repeated
  completion/dismissal writes are idempotent; stale requests from another tab/device must not
  resurrect an automatic invitation. Explicit replay can start a new tour run.
- Keep progress separate from profile/avatar work and private course records. Return only the
  eligibility and preference data needed for this UI.
- Register highlight targets through the relevant components and coordinator. Scope targeting and
  keyboard handlers to the active tour; do not introduce document-level interaction listeners.
  Missing or removed targets must defer/skip safely rather than pointing at empty space.
- On phones, coordinate the walkthrough with the sidebar drawer and a fitting tooltip/bottom panel.
  Avoid competing focus traps, clipped controls, and off-screen targets. Restore focus and any
  temporarily opened navigation appropriately after completion or dismissal.
- Support keyboard navigation, accessible step labels, Escape dismissal, reduced motion, and
  screen readers. Tour highlighting must not rely on color alone.
- If progress cannot be loaded or saved, leave the application usable and offer retry/replay.
  Do not auto-launch while eligibility is unknown, or repeatedly nag after a local dismissal
  during a retryable persistence failure.

## Testing Decisions

- The confirmed acceptance seam is the existing signed-in/public Playwright browser and API flows,
  with focused database tests for private onboarding persistence, cross-device behavior,
  idempotency, and owner isolation. Test externally visible behavior rather than implementation
  details, exact animation curves, or private component state.
- Delay real route/layout and client-data responses and verify a matching skeleton appears before
  content or an actionable error. Compare stable layouts at phone/tablet/desktop sizes and check
  major regions, column changes, control locations, height reservation, and overflow. Include
  intermediate widths and sidebar states rather than asserting brittle per-pixel text lengths.
- Verify a first server-rendered loading frame, missing/stale-bone recovery, repeated refreshes,
  changed study context, revoked sessions, account switching, keyboard navigation, axe, and
  Full/Reduced/Off behavior. Keep the existing heartbeat test coverage.
- During skeleton display and capture, assert no placeholder actions or additional generation,
  upload, review-rating, quiz-attempt, answer-save, or publishing requests. Check artifacts and
  rendered output for the absence of real/private fixture data or undisclosed answers.
- Test every card-type tile with pointer and keyboard input, selection defaults, multi-selection,
  the zero-selected disabled state, and exact submitted variants. Verify the local Quizzes button
  is absent while sidebar navigation still works.
- Exercise queued/building/ready/failed/cancelled jobs, cancellation/deletion confirmation, retry
  identity, reload recovery, safe support-copy success/failure, and clipboard fallback.
  Assert technical metadata and the malformed expansion symbol are absent from normal rows.
- Test invitation eligibility for empty/new and existing accounts; explicit start, Back/Next,
  Skip/Not now, completion, interrupted continuation, and Help replay. Verify reload and a second
  authenticated context share persisted progress, while a different account does not.
- Test both contextual tips with available and missing targets, publication ownership, mobile
  drawer coordination, active quiz exclusion, focus restoration, safe persistence failure,
  and stale concurrent updates. Assert that tutorial actions cannot cause study mutations.
- Reuse the existing fixture provider and database acceptance setup. Run relevant regression,
  type/quality checks, production build, dependency audit, CI, and hosted smoke checks before
  merging implementation changes.

## Out of Scope

- A new palette, navigation rewrite, component ecosystem, or profile/account settings feature.
- A long mandatory tutorial, new analytics/tracking, rewards for finishing onboarding, or a tour
  that spends AI credits or creates/publishes study data.
- Changes to grading, speed points, question generation policy, ward unlocks, vocabulary scheduling,
  sharing permissions, queue recovery, or retry identity.
- Showing real private data or hidden quiz answers to improve skeleton measurements.
- Replacing the agreed heartbeat loading screen, or predicting exact future result counts/text.
- New medication formats, multiplayer, branching cases, billing, or policy-copy changes.

## Further Notes

- The owner accepted all interview recommendations, explicitly selected Boneyard instead of the
  earlier Auto Skeleton suggestion, and approved the existing browser/API/database acceptance seams.
- Vocabulary generation now has selectable format tiles with examples and a default term-to-definition
  selection. The redundant local Quizzes link is removed; shared navigation remains.
- Quiz generation rows now keep status and actions prominent, without the technical disclosure.
  Failed jobs provide deliberate support copying with a manual fallback. Copied data includes a
  generic failure message rather than arbitrary source or model text.
- Study overview loading now uses Boneyard geometry from the real presentation view, with eight
  viewport widths, both sidebar states, server-rendered SVGs, motion controls, and safe fallback.
  Capture runs against an explicitly enabled local synthetic route. Quality checks detect stale
  source fingerprints and missing geometry. Other page identities and onboarding remain open.
- Quiz and vocabulary builders/history now share their live presentation components with capture.
  Their generated layouts include material summaries, difficulty and format controls, saved quiz
  rows, and deck cards. Capture uses each route's real content width. The 412-pixel phone frame
  handles a material-summary wrap point that differs from 390 pixels. Material-query state stays
  in the builder, so mounting the summary after a failed load cannot trigger a retry loop.
- Materials loading now reserves the live material counts, selection summary, and source rows.
  Source row and panel presentations are shared with isolated capture fixtures; upload, selection,
  rename, and replacement controllers are excluded from capture. Session-unknown loading remains
  neutral, and confirmed material content remains available during background refresh.
- Source review now streams captured heading, readable section, and section-navigation geometry
  after session verification. The neutral route loader covers unresolved identity. Capture shares
  the pure source presentation, without mounting diagram controllers or including private material
  or signed file URLs. Source RLS, text-quality warnings, original downloads, and errors are preserved.
- Owner quiz details now uses captured title/metadata, review actions, coverage, and question rows.
  Publication preview streams its reviewed snapshot and sharing-confirmation layout after session
  verification. Both reuse their live presentations while capture omits highlight, editing, and
  publication controllers. Closed answer panels are excluded; publishing permissions, revision
  checks, moderation holds, and deliberate confirmations remain unchanged.
- Progress has separate captured layouts for the plan/date form, initial history, selected-filter
  results, and lazy charts. Shared presentations preserve comparison rules and complete results
  tables; synthetic capture excludes closed table rows and all fetch/write/routing controllers.
  Same-course plan refresh failures retain confirmed tasks and date drafts with retry. Changing
  courses was verified to reset progress state through the existing route boundary, keeping prior
  history, results-table state, and unsaved dates out of the next course.
- Discovery has separate captured featured and filtered-search layouts for both guest and sidebar
  surfaces. Native search, featured periods, result links/like counts, and pagination share the live
  presentation. The existing request-scoped page-session helper selects one shell variant on the
  server, reusing the layout's verified identity without another lookup or client measurement.
  Neutral route loading still covers
  unresolved identity, while known search states stream their matching captured frame.
- Completed vocabulary review now has a captured header/options area, large flashcard, review
  summary, and card list using the live presentation components. Owned activity detail responses
  expose only kind/status metadata in private response headers. The client can choose this layout
  while a successful JSON body downloads, without another request or database lookup. Unknown,
  queued, legacy scenario, and error responses keep the neutral activity loader. Full response
  validation still controls the displayed activity, and background refresh retains review state.
- Boneyard 1.10.0's React wrapper waits for a measured width before selecting generated bones.
  This integration renders its generated geometry directly with CSS media queries, preserving
  server HTML without requiring measurement. Next's neutral route fallback still covers unresolved
  session identity and the framework's streamed-page boundary.
- The current malformed generation symbol is a mis-encoded minus sign in expanded-disclosure
  styling. Removing the disclosure resolves that specific affordance rather than guessing a font
fix.
- This spec extends the completed quiz-builders/playback reliability work. Preserve its verified
  session boundaries, source references, medication support, complete review, and audio behavior.
