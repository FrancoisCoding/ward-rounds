# Quiz builders, medication practice, and playback reliability

Status: implemented; final acceptance and deployment evidence are tracked in the validation record.

Tracking issue: [Spec #52](https://github.com/FrancoisCoding/ward-rounds/issues/52).

## Problem Statement

Students generate quizzes and vocabulary from selected materials, but the builders do not show
which materials will be used or let students adjust that selection in place. Some controls use
gray surfaces that conflict with the warm clinical palette. Navigation can briefly leave an empty
content area above a large footer.

During quizzes, heartbeat decorations distract from feedback, background music pauses while
saving or changing questions, and the score is split into three competing numbers. The final
Answer review can show one item from a five-question ward because it currently lists only
questions that lost credit. Reference excerpts can contain unreadable extracted text.

Students also need medication-category and treatment practice when their course material supports
it. The account-avatar contribution in PR #21 conflicts with the current shared components and
belongs in the application sidebar.

## Solution

Show and edit selected materials directly in both builders. Normalize controls to the existing
palette and provide useful skeletons throughout data-driven navigation. Add source-grounded
medication questions with two explicit answer groups. Present one prominent Points total,
continuous game music, complete end-of-run review, and references with expandable readable
excerpts. Resolve PR #21 against current main and place the functional account menu at the bottom
of the sidebar.

## User Stories

1. As a student, I want to see selected material titles before building a quiz, so that I know what will be tested.
2. As a student, I want to see selected materials before building vocabulary, so that I know which concepts will be generated.
3. As a student, I want to change material selections on either builder, so that I do not lose my place to adjust sources.
4. As a student, I want selection changes to persist across builders, so that they represent the same study set.
5. As a student, I want active jobs to retain their submitted sources, so that later selection changes do not alter work already running.
6. As a student, I want loading, empty, and failed source selections distinguished, so that I cannot accidentally generate from stale material.
7. As a student, I want controls to match the site's palette in every state, so that the interface feels coherent.
8. As a keyboard user, I want readable menus and visible focus, so that the visual cleanup preserves usability.
9. As a student navigating between pages, I want an immediate skeleton while data loads, so that the page never appears empty.
10. As a student, I want recovery options after loading fails, so that a skeleton cannot become an indefinite dead end.
11. As a student, I want medication questions only when my material supports them, so that practice stays relevant to my exam.
12. As a student, I want to identify a medication's category, so that I understand its classification.
13. As a student, I want to identify what a medication treats, so that I connect its classification with its use.
14. As a student, I want the two medication answer groups clearly labeled, so that I do not have to decipher sentence blanks.
15. As a student, I want partial credit for one correct medication answer group, so that feedback accurately reflects my understanding.
16. As a student, I want medication rationale and references, so that I can verify both answers in my material.
17. As a quiz owner, I want medication questions supported in editing and publication, so that the new format works throughout the quiz lifecycle.
18. As a student with material that does not cover medications, I want useful practice without forced drug questions, so that unsupported content is not invented.
19. As a quiz player, I want one large Points total, so that my earned progress is immediately understandable.
20. As a phone user, I want the score above the question, so that it does not crowd the answer choices.
21. As a desktop player, I want the score beside the question, so that it feels like a game without interrupting reading.
22. As a motion-sensitive player, I want score changes to honor Full, Reduced, and Off, so that presentation remains comfortable.
23. As a patient-case learner, I want pending grades withheld, so that a score animation cannot reveal an answer early.
24. As a player, I want feedback without heartbeat decorations, so that correct and incorrect answers remain clear and focused.
25. As a player, I want music to continue during saves, feedback, and question changes, so that transitions feel continuous.
26. As a player, I want deliberate pause, mute, completion, and exit to control sound reliably, so that I remain in control.
27. As a returning player, I want saved sound preferences to persist, so that continuity does not override my choices.
28. As a student finishing a ward, I want every answered question in review, so that a complete run does not appear incomplete.
29. As a student, I want my response and the correct response alongside explanations and references, so that review teaches me what to improve.
30. As a returning student, I want completed review to survive reload, so that it is based on my saved attempt.
31. As a student reviewing an older revision, I want its original answers and grades, so that later edits do not change what I learned from that attempt.
32. As a public player, I want complete review without access to private uploaded materials, so that publication boundaries remain intact.
33. As a student, I want references to show source name and slide or page first, so that unreadable quotes do not crowd feedback.
34. As a student, I want readable source excerpts available on demand, so that I can inspect evidence without distraction.
35. As a student, I want unusable extracted text flagged, so that generated questions do not rely on corrupted wording.
36. As a signed-in student, I want my avatar or initials in the sidebar, so that account controls have a consistent location.
37. As a student on a collapsed sidebar or phone drawer, I want the same accessible account menu, so that its actions remain reachable.
38. As a student, I want sign-out to work and clear private state, so that another person cannot see my study data.
39. As the owner, I want PR #21 reconciled with current components, so that its contribution is integrated without reverting the redesign.

## Implementation Decisions

### Selected materials in both builders

- Show the current selected-material count and titles immediately after source data loads, above
  the generation controls. Keep long titles readable and the primary generation action clear.
- Provide a Change materials panel with the existing source-selection behavior, usable directly
  on both Quiz and Vocabulary builders. Use existing shadcn primitives and local React handlers.
- Selection belongs to the current study set, not a separate copy per builder. Synchronize the
  affected source queries and material summaries after successful changes.
- Reflect unsaved/saving/failed selection changes clearly. Block generation while source loading
  or selection writes are pending, and after failed writes until the intended selection is resolved.
  A failed selection request must not silently generate from an earlier server selection.
- Retain the current selected-source limits, readable-text eligibility, ownership checks,
  generation idempotency, and retry semantics. Empty selections explain how to proceed.
- Generation captures its source IDs at submission. Changing selections afterward affects future
  requests only. Retrying an existing job retains that job's original sources and identity.

### Coherent controls and route loading

- Keep the established warm clinical palette. Use paper/cream input and menu surfaces, forest
  primary actions, restrained mint hover/selection states, and existing semantic error colors.
- Audit buttons, inputs, textareas, selects, option lists, popovers, menus, disabled controls,
  and focus states across signed-in and public pages. Remove mismatched hard-coded gray surfaces
  and reconcile shared tokens without flattening every control into the same visual hierarchy.
- Keep shadcn and the current compatible Base UI foundation. Preserve readable contrast,
  clear disabled states, minimum 44-pixel targets, and visible keyboard focus.
- Cover all data-driven routes with suitable skeletons, including builders, vocabulary review,
  quiz details/editing/publication, sources, progress, Discovery, and saved/public play. Retain
  existing appropriate loading treatments, including the heartbeat loading screen.
- Cover both route-level server waits and client query loading. Audit awaited layout/session
  boundaries as well as page components; a page loading boundary alone may not cover layout work.
- Reserve an appropriate content height while waiting so a large footer never occupies an empty
  main area. Retain the surrounding shell when safe and use region-specific skeletons for details.
- Announce loading accessibly without exposing placeholder values as real scores or answers.
  Provide explicit empty, error, and retry states. Never show another account's or study set's
  cached content while resolving ownership or a changed course context.

### Medication questions

- Introduce an explicit medication question format in the typed question contract. Present the
  medication name and two separate choice groups: Medication category and What it treats.
- Each group requires exactly one selected answer, with plausible alternatives. Do not present
  this as sentence cloze or require free-text grading. Keep option identities stable for saves,
  restored selections, shuffling, editing, and review.
- Include medication questions at any difficulty when the selected material explicitly supports
  the medication, its category, and its treatment indication. Difficulty changes the reasoning
  demanded within the available facts, not whether the format is permitted.
- Distinguish category and treatment using the terminology in the supplied source. Do not assume
  brand/generic equivalence, indications, doses, or clinical facts absent from that material.
- Ground both correct groups in one or more verified passages. Support may span selected sources,
  but medication mentions alone do not justify filling gaps from model memory or outside sources.
- Use no mandatory medication quota. Omit this format when either required fact is unsupported,
  while continuing to generate other supported questions and maintaining source coverage.
- Grade deterministically through the existing server grading system: 50 percent credit for
  each correct group and 100 percent only for both. Wrong groups cannot earn credit.
- For this paired format, use the existing cloze-style 60-second speed window: a maximum
  100-point speed bonus tapering to zero, awarded only when both groups are correct in timed play.
  Preserve the existing global point formula and timing modes for all other formats.
- Explain credit group by group and provide rationale, testing tips, and citations for both facts.
- Support the format across generation validation, playable contracts, quiz editing, publish
  preview/public play, partial-credit explanations, completed review, and practice generation.
- Preserve saved revisions and historical scoring. Old quizzes remain playable without rewriting
  their question formats, answers, or grades. Migrations, if necessary, must be additive and tested.

### One score and restrained feedback

- Show one large NumberFlow total labeled Points. Use a restrained gamified score area beside the
  question on desktop and above it on narrower screens, without shrinking answer controls.
- Remove the separate accuracy-points, speed-points, and total-points tiles from primary gameplay
  and completion summaries. Keep accuracy percentage in results and clear partial-credit feedback.
- Keep scoring, timing, speed taper, leaderboard ordering, and unlock thresholds unchanged.
  Display only the total available under the current scoring mode. Do not fabricate a numeric
  score for unscored review or change untimed scoring policy to fill an empty panel.
- Consume server-disclosed totals only. Pending case marks must not affect visible totals,
  animation targets, rewards, or assistive announcements before permitted disclosure.
- Preserve immediate static restore and Full/Reduced/Off behavior. Replaying an explanation or
  reloading results must not appear to award points again.
- Remove the heartbeat/sensor decoration from correct, incorrect, and partially correct feedback,
  and remove it above final ward/quiz results. Keep readable feedback labels, streak text where
  applicable, and appropriate point feedback. Remove any resulting empty decorative container.
- Keep heartbeat branding and loading animations; their removal was not requested.

### Continuous music and independent sound controls

- Separate the run's music lifecycle from question-local ticking and answer-save state. Own the
  music session at the active run boundary so saving, retrying, showing feedback, and moving to
  the next question do not pause, restart, re-seek, or create overlapping music loops.
- Continue music through transient request failures while the player remains in the active run.
  Selection/correct/incorrect/partial effects must not restart or silence the background track.
- Pause music for explicit quiz pause; resume it after explicit resume. Completion, exit, and
  mute stop audible playback. Preserve user volume and mute preferences.
- Ticking remains optional and follows the saved question timer: stop it while paused, while
  submitting, after submission, and when the run completes. Music continuity does not imply
  continuous ticking or a change to elapsed-time or speed-point calculation.
- Retain gesture-based audio start, browser audio constraints, unavailable/retry behavior,
  silent gameplay, and disposal on exit. Scope playback to one current run and avoid global
  Howler changes that affect unrelated surfaces. Motion and sound remain independent.

### Complete answer review

- Replace the misleading subset-only Answer review with a complete review of every question
  answered in the completed ward/run, in that attempt's order. Apply it to solo, public, and sample.
- Show a truthful reviewed-question count, each question, the saved response, correct answer or
  rubric as appropriate, saved outcome/partial-credit detail, rationale, testing tip, and references.
  Clearly distinguish self-review from a scored answer; do not invent a grade for legacy content.
- Default to all questions, including fully correct answers. A five-question completed ward
  must expose all five even when only one question lost credit. Scope private ward review to
  that ward rather than accidentally including unanswered questions elsewhere in the quiz.
- Derive review from persisted answers and the attempt's pinned quiz revision or public snapshot.
  Do not regrade historical attempts using the current answer key. Preserve case-stage order.
- Preserve delayed case disclosure during play. A complete-run review is not an excuse to fetch
  or ship undisclosed intermediate answers to the client early.
- Reload, resume, and retry must yield the same review without duplicate rewards or submissions.
- Preserve private/public boundaries. Public review contains only approved public question data;
  it must not expose private uploads, source excerpts, private source identifiers, or private source links
  that were not part of publication. Private review retains its authorized references/highlights.

### References and extraction quality

- Show source title and slide/page locator first. Put readable supporting text behind a keyboard-
  accessible Show source excerpt disclosure. Apply equivalent safe presentation to case review
  and other quiz-reference surfaces; public content continues to follow publication boundaries.
- The reported garbled string resembles an extraction or font/encoding problem, but its exact
  cause is not yet verified. Reproduce it using a fixture before choosing a repair. The reported
  sample is preserved here as test input, not as verified clinical wording:

  > 0ĞƐƚƌƵĐƚŝŽŶ↑ŽĨ↑ƉĂƌŝĞƚĂů↑ĐĞůůƐ↑ї↑ achlorhydria, loss of intrinsic factor, pernicious anemia

- Preserve the original upload and traceable section positions. Recover characters only when a
  deterministic encoding or font mapping is verifiable against the source. Preserve legitimate
  accented letters, Greek symbols, units, mathematical signs, and clinical notation.
- Do not blanket-strip non-ASCII characters or use AI to guess missing clinical wording. If a
  passage cannot be reliably recovered, flag its text quality, omit it from new generation and
  evidence matching, and continue with usable passages. Report reduced source coverage honestly.
- Existing quiz keys and grades stay unchanged. An unreadable stored excerpt should show a clear
  unavailable/quality message in its disclosure, with the authorized source locator still usable.
  Do not silently rewrite a saved question or trigger paid regeneration as a display-side repair.
- Keep quoted evidence verifiable after any accepted normalization. Do not weaken grounding
  validation simply to make a corrupted passage pass.

### Reconcile PR #21 and move the account menu

- Resolve PR #21 against current main on its existing contribution branch, preserving contributor
  history. Reconcile conflicts deliberately and merge only after its final checks pass.
- Retain current shared primitives, design tokens, layouts, bundling configuration, and working
  menu behavior. Do not accept the older PR's shared files wholesale or replace Base UI solely
  because that branch included earlier shadcn setup. Reconcile the lockfile from actual needs.
- Place the avatar/account trigger at the sidebar bottom. Support the collapsed desktop sidebar
  and mobile drawer, with an accessible name, 44-pixel target, menu keyboard behavior, Escape,
  and reliable return focus. Avoid a duplicate account menu in the public site header.
- Show the validated account avatar when available; use existing initials logic when absent,
  blocked, or failed. Retain safe avatar URL validation and no-referrer image requests.
- Use the current authenticated account contract and privacy-aware caching. Wire working sign-out
  to the existing session cleanup and remove the duplicate standalone sign-out action if replaced.
- Omit nonfunctional Profile, Billing, and Settings entries. Settings, avatar uploads, profile
  editing, and billing are explicitly deferred by the owner for this work.

### Delivery boundaries

- Implement in reviewable slices: material visibility/selection and loading/control consistency;
  medication contract/generation/grading/review support; music, complete review, references, and
  score/feedback presentation; and reconciliation of the existing avatar PR.
- Keep TypeScript boundaries strongly typed with runtime validation. No explicit any/unknown,
  debug logging, document/window interaction listeners, or framework replacements.
- Preserve authentication, source ownership, uploads, generation retries, quiz revisions,
  patient-case secrecy, schedules, exports, publication rights, moderation, and approved policy copy.
- Use feature/docs branch names and FrancoisCoding authorship, per the owner's standing request.
  Merge passing implementation PRs into main; do not merge conflicting or failing PRs merely to
  clear their status. This spec does not itself resolve or merge PR #21.

## Testing Decisions

- The owner approved the existing signed-in/public browser flows and server/database contracts
  as the primary acceptance seams. Prefer externally visible outcomes over component internals,
  exact CSS snapshots, animation curves, or tests that mirror the implementation.
- Use Playwright across approximately 390-, 768-, and 1440-pixel layouts with keyboard, axe,
  touch targets, readable long titles, and no overflow. Continue using Playwright rather than
  NVDA or computer use for this acceptance work.
- Delay navigation, session/layout responses, and client data calls deliberately. Assert that
  each affected route shows a meaningful skeleton/content region, then content or an actionable
  error, without an empty main area dominated by the footer. Verify no stale-account disclosure.
- Change source selections on each builder, navigate between them, reload, fail/retry a selection
  write, and submit generation. Assert the job receives exactly the confirmed owned sources.
  Changing selection during an existing job must not change its sources or retry identity.
- Test medication generation using fixtures with both facts, one missing fact, mentions only,
  conflicting/ambiguous wording, non-medication notes, and instructions embedded in source text.
  Unsupported paired questions must not be published. Cover correct, half-correct, and incorrect
  grades; submission completeness; fully-correct-only speed awards; save/resume; editing; public
  play; and unchanged older formats/revisions.
- Extend current audio probes to verify continuous background playback through answer save,
  failed-save retry, feedback, and next-question transitions. Verify one loop, explicit pause and
  resume, mute/volume persistence, completion/exit cleanup, separate ticking, unavailable audio,
  and an unchanged saved timer/grade. Avoid timing assertions based only on audible perception.
- Complete five-question runs with every answer correct, one wrong, several partial, mixed formats,
  and a patient scenario. Require five review entries, original order/answers/grades, and reload
  persistence. Verify revision edits do not change completed review or expose case feedback early.
  Check the same contract for public play without private source leakage and for the sample.
- Test reference disclosures and text-quality fixtures containing the supplied garbled-text case,
  valid symbols/units/accents, recoverable encodings, and unreadable passages. Assert preserved
  locators/original files, usable-section generation, and no silent historical regrading.
- Assert one primary Points number, correct disclosure/restore behavior, no duplicate rewards,
  and motion preferences. Check that heartbeat decorations are absent in feedback/results while
  the loading treatment and feedback functionality remain available.
- Test the reconciled avatar PR with Google image, no image, failed image, initials, signed-out
  pages, collapsed sidebar, phone drawer, keyboard menu/focus, and sign-out/session revocation.
  Run the complete existing regression suite, quality/type checks, production build, relevant
  database migrations/tests, dependency audit, CI, and hosted smoke checks before merging.

## Out of Scope

- A new palette, dark-mode project, or replacement component ecosystem.
- Account settings, profile editing, billing, avatar uploads, and public registration redesign.
- External drug databases, clinical advice, dosing questions, or invented facts absent from sources.
- A mandatory medication percentage, extra Gemini grading calls, or changes to global scoring,
  leaderboard ranking, unlock thresholds, untimed policy, or vocabulary scheduling.
- Branching scenarios, multiplayer, new analytics/tracking, and policy-copy changes.
- Automatic rewriting/regrading of saved quizzes or automatic paid regeneration for old excerpts.

## Further Notes

- All eight interview recommendations, including the acceptance approach, were confirmed by the
  owner. No product-choice questions remain open for this spec.
- PR #21: https://github.com/FrancoisCoding/ward-rounds/pull/21
- This work follows completed product-design spec #45. It corrects reported behavior and extends
  the question contract without reopening the approved design direction.
- Confirmed code findings: builders currently expose counts rather than an editable source list;
  question-local audio activity disables playback during saving/unmount; completed review filters
  out fully correct or non-breakdown answers; evidence excerpts are rendered directly; and the
  avatar PR conflicts with newer shared components. Gray-surface coverage, route-loading gaps,
  and the exact extraction defect still require reproduction during implementation.
