# Patient scenarios and vocabulary study specification

## Problem Statement

Students need to practice decisions across a patient's presentation, immediate action,
diagnosis, and continued care. Individual questions do not always show whether a student
can connect those decisions. Immediate explanations can also reveal answers to later
questions in the same case.

Students also need a way to learn terminology from their own course materials and revisit
it over time. Repeatedly generating quizzes is a costly and indirect way to practice recall.
Vocabulary study should complement clinical application and preserve source references.

## Solution

Add two study activities alongside existing quizzes:

- **Patient scenarios:** a patient chart followed by priority action, diagnosis, and continued
  care questions. Use a fixed timeline and exam-mode feedback after the complete case.
- **Vocabulary decks:** generated, editable cards with answer reveal, self-ratings, spaced
  reviews, daily due cards, cross-device progress, and Anki-compatible text export.

Both activities use selected uploaded materials, validated source references, existing
private study sets, and responsive, accessible interfaces.

### Confirmed decisions

| Topic | First release |
| --- | --- |
| Scenario progression | Fixed; branching is deferred. |
| Scenario feedback | Exam mode only; reveal explanations after the complete case. |
| Diagnosis | Clearly labeled medical conditions or nursing diagnoses, when source-supported. |
| Vocabulary review | Again, Hard, Good, and Easy with spaced repetition. |
| Vocabulary formats | Basic recall, reverse recall, and fill-in-the-blank cards. |
| Deck management | Edit and delete generated content; retain source references. |
| Export | Anki-compatible export. |
| Visibility | Private decks; public deck sharing comes later. |
| Acceptance testing | Existing browser/API flows and database integration tests, as approved. |

The scheduler choice, daily new-card limit, generation limits, and export packaging below
are implementation defaults. They were not separate user requirements.

## User Stories

1. As a student, I want to select uploaded materials for patient scenarios, so that my
   practice follows my course content.
2. As a student, I want signs, symptoms, assessments, and nursing notes in one patient chart,
   so that I can interpret the presentation before choosing an action.
3. As a student, I want priority-action questions before diagnosis questions, so that I can
   practice the requested decision sequence.
4. As a student, I want medical conditions and nursing diagnoses labeled separately, so that
   I understand which kind of answer is expected.
5. As a student, I want continued-care questions, so that I can practice interventions,
   monitoring, evaluation, and teaching supported by my materials.
6. As a student, I want later chart updates to appear only when reached, so that I interpret
   each decision using the information available at that point.
7. As a student, I want to continue after submitting any answer, so that a mistake does not
   prevent me from completing the case.
8. As a student, I want feedback withheld until the case ends, so that explanations do not
   reveal later answers during my attempt.
9. As a student, I want saved responses and case position to resume across devices, so that
   interruptions do not lose my work.
10. As a student, I want explanations and references for every stage after completion, so
    that I can trace my decisions back to the material.
11. As a student, I want a clear partial-credit breakdown, so that I know which selections
    helped or reduced my score.
12. As a student, I want results grouped by decision stage, so that I can distinguish problems
    with prioritization, diagnosis, and continued care.
13. As a student, I want to replay a case with independently shuffled options, so that I do
    not learn answer positions.
14. As a student, I want source limitations disclosed, so that I can distinguish incomplete
    material from an error in my answers.
15. As a student, I want to generate vocabulary from selected materials, so that I study
    terms relevant to my course.
16. As a student, I want concise definitions and context, so that each card tests one idea.
17. As a student, I want reverse and fill-in-the-blank cards when useful, so that I can recall
    a concept from different prompts.
18. As a student, I want source references on the revealed answer, so that I can verify it.
19. As a student, I want to edit generated vocabulary, so that I can correct errors and use
    my instructor's preferred wording.
20. As a student, I want to delete or suspend a card, so that irrelevant content leaves my
    review queue.
21. As a student, I want to reveal the answer before rating my recall, so that review remains
    an active recall activity.
22. As a student, I want Again, Hard, Good, and Easy explained, so that I can rate consistently.
23. As a student, I want reviews scheduled from my ratings, so that difficult cards return
    sooner and familiar cards are spaced out.
24. As a student, I want daily due cards and a manageable number of new cards, so that I can
    build a sustainable study routine.
25. As a student, I want progress synchronized across devices, so that I do not review the
    same saved state twice.
26. As a student, I want failed saves to be retryable, so that a connection problem does not
    silently advance my schedule or lose my response.
27. As a student, I want related cards spaced apart, so that one card does not immediately
    reveal the answer to another.
28. As a student, I want review counts and upcoming work, so that I can see progress without
    treating self-ratings as an exam score.
29. As a student, I want to export a deck for Anki, so that I can study its content there.
30. As a student, I want export instructions and limitations, so that I understand what
    transfers and what remains in Ward Rounds.
31. As a student, I want decks private by default, so that my uploaded materials and study
    history are not shared with other users.
32. As a student, I want usable touch and keyboard controls, so that I can study on a phone,
    tablet, or computer.
33. As a student, I want to distinguish queued, generating, partial, failed, and completed
    generation, so that I know when to wait, review, or retry.
34. As a returning student, I want existing quizzes and saved grades preserved, so that these
    activities do not change my prior results.

## Implementation Decisions

### Existing behavior and shared architecture

- Reuse the study library, source extraction, background generation, citation validation,
  deterministic scoring, resume flows, and private study-plan infrastructure.
- Existing linked cases support two or three ordered questions and immediate feedback.
  Preserve that behavior for old quizzes and attempts. New patient scenarios use an explicit,
  versioned exam-mode contract rather than changing all existing quiz feedback.
- Distinguish quiz, patient-scenario collection, and vocabulary-deck generation requests with
  a validated artifact kind. Existing requests and saved jobs retain quiz semantics.
- Use Gemini for grounded content generation only. Score scenario selections with stored keys;
  schedule card reviews with application code. Neither path calls Gemini during study.
- Use explicit TypeScript interfaces, discriminated unions, and runtime validation at input,
  model-output, database, and response boundaries. Introduce no explicit any or unknown types,
  debug logs, or document-level event listeners.
- Retain Next.js, TypeScript, TanStack Query, Tailwind, the existing shadcn components, and
  Supabase. Apply additive migrations with row-level security and scoped server operations.
- This specification does not authorize implementation or production schema changes yet.

### Patient scenario generation and structure

- Offer Generate patient scenarios from a study set with selected sources and a reasoning
  difficulty. Difficulty affects the complexity of reasoning, not a fixed response format.
- Each case has a stable ID, title, source references, shared patient chart, and three ordered
  stages: priority action, diagnosis, and continued care. The chart is context, not a fourth
  scored stage. Each stage contains one supported, objectively scored item in the first release.
- Record the diagnosis kind explicitly as medical condition or nursing diagnosis. Generate
  both kinds across a collection when the selected material supports them; do not force both
  into every case or present them as interchangeable labels.
- Build initial charts from source-supported signs, symptoms, assessments, observations,
  vitals, labs, and nursing notes as available. Missing fields remain absent. Case-specific
  synthetic details must be marked as fictional and must not invent clinical thresholds,
  medication doses, or diagnostic evidence absent from the selected material.
- Use fictional patient identities. Do not reproduce real patient identifiers from uploads.
  If identifiable material is detected, withhold the affected case and flag it for review.
- A later stage may add a fixed authored update. Every player receives the same timeline
  regardless of earlier answers. State the care actually given in that authored timeline;
  do not imply that the player's incorrect choice caused an outcome.
- Use existing multiple-choice, select-all, dropdown cloze, or bow-tie response formats only
  where the task and references support them. Validate every key and group selection count.
- Generate complete, coherent cases in bounded batches. Count stage questions toward existing
  generation limits, keep each case together, and disclose supported cases and coverage gaps.
  Do not invent a diagnosis or care stage just to complete an unsupported case.
- Keep a case within one play unit. Do not shuffle its stages or split it between wards.
  Shuffle independent choices while preserving identifiers, group order, and chart chronology.

### Exam-mode progression, scoring, and disclosure

- Show the chart and current stage, stage position, and an explicit notice that explanations
  appear after the case. Submission locks that stage's response and advances regardless of
  correctness. There is no accuracy gate between stages.
- Grade and save responses on the server, but return only a saved acknowledgment and allowed
  next-stage content until all three stages have been submitted.
- Before completion, withhold correct keys, item grades, partial-credit breakdowns, earned
  points, rationales, answer-revealing tips or excerpts, and future chart updates. Apply this
  to submission, resume, history, and related result endpoints, not just the visible screen.
- A student may revisit earlier chart information and their locked selections. They cannot
  change submitted responses or fetch future stages. Do not mark a selection as right or
  wrong or play outcome sounds before case completion.
- Completion atomically unlocks the case review. Reveal item-level answers, rationales,
  references, tips, partial-credit details, accuracy, and any existing game-score components.
  Feedback is released per completed case, not postponed until an entire collection ends.
- Retain the existing scoring policy and timer preference. A timed case uses the existing
  count-up timing and per-item speed rules, with points withheld until completion. An untimed
  case has no speed bonus. Do not add an exam countdown or a new scoring formula.
- Pin attempts to case content and scoring revisions. Duplicate submissions return the saved
  outcome; competing changes cannot rescore a locked response. Resumes retain timing state,
  selected choices, chart visibility, and saved option order.
- Scenario navigation is completion-based. A wrong answer cannot block the remaining case
  or the next case. Existing ordinary-quiz ward unlock rules remain unchanged.
- Label stage-level and topic-level diagnostics, and feed objectively scored outcomes into
  the existing private study plan. A replay starts a distinct attempt without overwriting
  earlier grades. Replay changes option positions, not the authored patient timeline.
- Cases start private. Initial delivery covers private creation, review, and play. Do not
  publish them through existing public-quiz routes until exam-mode disclosure and publication
  support are explicitly implemented and tested.

### Vocabulary generation and content model

- Offer Generate vocabulary from selected sources. Keep vocabulary decks distinct from
  quizzes, grouped under their study set, with search and topic/tag filters.
- A vocabulary note represents one concept: term or abbreviation, concise definition, optional
  source-supported context or distinguishing feature, tags, and verified source references.
  A card is one recall prompt derived from that note and has its own review state.
- Support basic term-to-definition, reverse definition-to-term, and cloze recall. Offer card
  types as generation choices; basic is the default, with reverse and cloze optional.
- Generate each concept once, then derive supported card variants without additional model
  calls for each variant. First-release cloze cards hide one atomic answer in a contextual
  sentence; avoid paragraphs or multiple independent facts on one card.
- Do not generate reverse prompts with several equally valid answers or cloze prompts that
  expose the hidden term elsewhere in the front. Skip unsupported variants with a visible
  explanation instead of producing confusing cards.
- Deduplicate equivalent concepts within the selected course context while preserving
  source references. Keep distinct meanings of the same abbreviation separate and label
  their context. Regeneration must not overwrite student edits or silently duplicate cards.
- Extract candidate terms across the full selected material, then generate in bounded batches.
  Use a configurable first-release maximum of 200 notes per generation job. Show coverage,
  omissions, and the limit when reached; allow a subsequent batch for remaining concepts.
  Never represent an arbitrary short output as complete coverage of a long lecture.
- Accept only grounded notes with valid references and correct content structure. Save a
  useful partial deck with explicit gaps when some candidates fail; otherwise show an
  actionable failure and a retry option. Reuse queued/processing/cancel/retry job behavior.

### Editing, revisions, and private persistence

- Support deck title/description, note term/definition/context, tags, and cloze prompt edits.
  Validate derived cards after edits. Allow individual card suspension/resumption, note
  deletion, and deck deletion with confirmation where saved study history is removed.
- Persist decks, note revisions, cards, review states, review sessions, and append-only review
  events. Each record belongs to its authenticated owner and its study set.
- A review event identifies the card and content revision, saved rating, server timestamp,
  prior state, resulting state, scheduler version, and idempotency key. Avoid duplicating
  entire uploaded documents in review records.
- Correcting the meaning or tested answer resets affected cards to new and cancels their
  outstanding review tokens. Preserve prior events with the old revision. Deck-title,
  description, and tag edits do not reset schedules.
- Historical scenario grades and card events remain tied to the content actually studied.
  Source deletion makes citation navigation show Source unavailable; it does not silently
  rewrite existing study content. Deleting a study set deletes its private decks and cases
  under the same account-owned deletion lifecycle as existing study content.
- Deny cross-account reads, edits, reviews, generation status access, and exports at both
  application and database boundaries. Keep these activities and their metadata out of
  Discovery, public search, leaderboards, and public sitemaps in the first release.

### Vocabulary review and scheduling

- Begin a review from due cards, followed by new cards within the daily limit. Show only the
  prompt initially. Reveal the answer and references with an explicit button, then enable
  Again, Hard, Good, and Easy. Self-rating is not automatic correctness grading.
- Explain Again as not recalled, Hard as recalled with difficulty, Good as recalled normally,
  and Easy as recalled readily. Do not encourage Hard when the answer was forgotten.
- Use a versioned FSRS scheduler through the TypeScript implementation, pinned to a verified
  release. Start with its documented default model and parameters and a 0.9 retention target.
  Persist the algorithm and parameter version; upgrading a dependency must not silently
  reinterpret existing schedules. No personalized parameter optimization in this release.
  See the [official ts-fsrs documentation](https://open-spaced-repetition.github.io/ts-fsrs/).
- Run scheduling on the server using the server clock. Store due timestamps in UTC and retain
  the learner's IANA study timezone for daily boundaries. Default it from their device, allow
  correction in vocabulary preferences, and handle daylight-saving transitions explicitly.
- Default to 20 new cards per learner per local study day across decks, adjustable in vocabulary
  preferences. Due reviews are not counted against that new-card allowance or hidden when
  it is reached. Enforce daily introduction counts atomically across sessions.
- Bury sibling cards from the same concept until the next local study day after one variant
  is reviewed. Relearning of that same card is allowed when scheduled. Do not introduce
  siblings merely to meet the daily new-card goal.
- Record answer reveal and issue an owner-bound review token. Rating requires that token,
  the expected card-state/content revision, and a stable request ID. In one transaction,
  lock current state, append one review event, and persist one new schedule.
- Repeating the same successful rating request returns its prior outcome without advancing
  again. A different rating against stale state is rejected with a reload/recovery message.
  A failed save preserves the pending rating for retry and does not claim progress was saved.
- Resume an interrupted review on another device using server state. If no cards are due,
  show the next due time and allow deck browsing without changing schedules. Offline review
  queues and unscheduled cram sessions are deferred.
- Show due, new, reviewed-today, and upcoming-review counts. Distinguish unique cards reviewed
  from repeat review events. Label recall ratings as self-assessed; never include them in
  quiz accuracy, competitive points, public leaderboards, or objective mastery calculations.
- Add due vocabulary work to the private study plan as a separate activity. Do not turn an
  Again rating into a failed clinical quiz answer or a claim of clinical incompetence.

### Anki-compatible export

- Provide owner-only export of a deck's latest active content as a ZIP containing separate
  UTF-8 tab-delimited Basic and Cloze text files, plus a short import guide. Basic exports
  include reverse cards as independent prompts; cloze exports use Anki cloze syntax.
- Export fronts, answers, context, tags, and human-readable source titles/locations. Exclude
  account identifiers, internal source IDs, private URLs, signed download links, and raw
  uploaded files. Do not export schedules, review history, or unpublished private files.
- Quote field separators, quotes, and line breaks correctly. Escape user/model markup before
  adding controlled HTML such as line breaks; preserve literal clinical comparison symbols.
  Do not allow executable markup or arbitrary media references in exports.
- Include separator, note-type, and HTML import settings and explain the tag mapping. Use
  built-in Basic and Cloze note types; do not require an add-on. Explain Anki's first-field
  duplicate matching: identical reimports can update notes, but changed prompts may create
  new notes. Do not manufacture Anki internal GUIDs or promise two-way identity synchronization.
  These choices follow the [Anki text import documentation](https://docs.ankiweb.net/manual/importing/text-files).
- Review scheduling in Anki begins independently. Ward Rounds schedules do not transfer or
  synchronize. Native packaged decks, Anki account integration, and import back into Ward
  Rounds are deferred.

### Interface and operational behavior

- Add clear Quizzes, Patient scenarios, and Vocabulary entry points within a study set using
  the established palette and component system. Keep generation choices separate from review
  actions. Do not rebuild the account/profile interface.
- Use readable chart sections, a visible three-stage step indicator, explicit submission
  labels, and a completion review grouped in clinical order. Clearly label authored updates.
- Use a focused card surface, a separate Reveal answer button, and four labeled rating
  controls with short helper text. Do not require clicking an entire card to flip it, dragging,
  hover, or document-level keyboard listeners.
- Support phone, tablet, and desktop; controls have at least 44-pixel touch targets, visible
  keyboard focus, readable contrast, and screen-reader labels. Preserve focus through reveal,
  save, next-stage, retry, and completion transitions. Respect reduced-motion preferences.
- Use skeletons for initial loads, spinners during generation and saving, and Sonner for
  action confirmations. Use persistent, actionable errors for failed generation and saves.
- Queue generation with bounded concurrency and resumable batches. Page deck lists and note
  browsers, index owner/due-state lookups, and cache validated generation artifacts. Do not
  download an entire deck or its answers to show the next recall prompt.
- Keep credentials server-side. Treat uploaded and model-generated text as untrusted content,
  never as instructions. Apply existing rate limits, same-origin mutation checks, input-size
  limits, and safe error handling. No debug output or raw clinical uploads in logs.

## Testing Decisions

Use the existing signed-in browser/API acceptance boundary and database integration harness,
as approved by the user. Test outcomes visible to learners and access-control callers rather
than component internals or private scheduler implementation details.

- Generate grounded cases and notes from deterministic fixtures representing long decks,
  short notes, abbreviations with different meanings, conflicting sources, and insufficient
  material. Assert valid references, complete cases, deduplication, coverage warnings,
  partial results, retries, cancellation, and protection of edited notes.
- Complete a three-stage case with an incorrect first answer and a partially correct later
  answer. Verify continued navigation, fixed updates, source-based final explanations, and
  the existing saved partial-credit rules. Check each diagnosis kind's visible label.
- Inspect submission, resume, history, and direct review responses before completion: no
  correct keys, feedback, points, future updates, or answer-bearing excerpts may leak.
  Completion reveals only the finished case's review. An abandoned case stays unrevealed.
- Resume a case on a second browser session and preserve order, chart timeline, responses,
  timing preference, and delayed feedback. Duplicate submits and concurrent completion must
  not grade twice. Legacy quiz attempts retain their original behavior and scores.
- Generate a deck, edit it, suspend a card, reveal and rate a card, reload, and resume from
  another device. Check self-rating labels, daily counts, sibling burial, source navigation,
  stale-edit recovery, no-due states, and deletion behavior.
- Test the scheduler through the review service with a controlled clock and pinned version.
  Cover all four ratings, learning/relearning, overdue reviews, daily limits, timezone and
  daylight-saving boundaries, suspended cards, content resets, and unchanged metadata edits.
- Submit duplicate and competing ratings from two sessions. Assert exactly one event and
  schedule change per accepted review, stable retry results, and clear stale-state recovery.
- Verify an owner, another signed-in account, and a guest against all read, mutation,
  generation-status, citation, and export endpoints and underlying row-level policies.
- Parse exports independently and manually import a representative Basic/Cloze bundle in
  Anki before declaring compatibility. Cover reverse cards, Unicode, tabs, quotes, multiline
  text, comparison symbols, malicious markup, source text, and unchanged reimports. Confirm
  schedules and private identifiers are absent. Record the Anki version used for that check.
- Exercise keyboard-only use on desktop and phone/tablet layouts. Check focus, overflow,
  loading/error states, reduced motion, automated axe results, and a separate manual
  screen-reader pass. Treat automated checks as evidence, not proof of full accessibility.
- Reuse existing worker, saved-ward, public-disclosure, and study-plan regression tests.
  Run repository quality checks, typecheck, production build, and the relevant database and
  browser suites. Use a small synthetic source for an optional live Gemini smoke test.

## Out of Scope

- Branching outcomes, dynamic deterioration, conversation with an AI patient, or diagnosis
  and care generated live in response to student answers.
- Immediate-feedback learning mode for new scenarios in the first release.
- AI grading, open-ended generated scenario responses, or patient-care advice outside the
  supplied educational material.
- Public scenario publication and public vocabulary decks, deck likes/comments, multiplayer,
  and vocabulary leaderboards.
- Anki account sync, native packaged-deck files, transfer of scheduling history, and offline
  review queues.
- Automatic personal FSRS optimization, complex multi-blank cloze notes, and cram-mode scoring.
- Image occlusion, narrated cards, new source ingestion formats, or custom illustrations.
- Account/profile UI changes and changes to existing quiz scoring or saved attempts.

## Further Notes

- Implementation tracker: [issue #30](https://github.com/FrancoisCoding/ward-rounds/issues/30).
- Implement in reviewable slices: exam-mode persistence and disclosure; scenario generation
  and play; vocabulary generation and editing; transactional review scheduling and UI;
  Anki-compatible export; study-plan integration and acceptance verification.
- Keep changes additive and verify old quiz revisions and active attempts before rollout.
  Use the approved acceptance flows as the release gate for each corresponding slice.
- This is educational practice from uploaded course material. Do not claim exam prediction,
  clinical certification, or a retention guarantee. Show source gaps and contradictions
  rather than silently replacing course content with outside medical claims.
- The requested Grill Me wrapper was located, but its referenced grilling and domain-modeling
  dependencies were unavailable. The decisions above come from the direct interview and the
  user's explicit acceptance of its recommendations and testing approach.
