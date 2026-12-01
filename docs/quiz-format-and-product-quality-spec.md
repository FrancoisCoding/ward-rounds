# Ward Rounds quiz format and product quality specification

## Problem Statement

The home page gives students little context about what Ward Rounds does. The public sample
also sets different expectations from the saved ward experience. Students need to rename
uploaded materials, and browser tabs need to identify the screen they have open.

Quiz difficulty currently determines which controls can appear. Students want difficulty
to reflect the clinical reasoning they need to practice, with a mix of formats they
recognize from nursing exams. The codebase also needs a strongly typed contract for those
formats and a clean repository.

## Solution

Use a compact home page to show the path from uploaded materials to a practice ward,
immediate feedback, and a study plan. Bring the public sample into the same visual and
interaction system as saved wards. Let students rename their own materials in the library
and identify every screen by its browser title.

Generate nursing practice from the same supported formats at each difficulty, with the
complexity of the reasoning changing across levels. Introduce dropdown cloze, shared-patient
case studies, and bow-tie questions alongside multiple choice and select-all-that-apply.
Validate answer keys before publishing a quiz and grade structured responses locally.

## User Stories

1. As a visitor, I want to understand what Ward Rounds does from the home page, so that I can
   decide whether it fits how I study.
2. As a visitor, I want the home page to show the upload, practice, and review workflow,
   so that I know what happens to my class materials.
3. As a prospective student, I want the sample to feel like a real saved ward, so that it
   helps me decide whether to use the study library.
4. As a prospective student, I want to try the sample without signing in, so that I can
   evaluate the practice experience quickly.
5. As a student, I want to rename an uploaded material, so that I can identify it in a
   crowded study set.
6. As a student, I want renamed materials to stay attached to my quiz citations and uploaded
   files, so that I can find the same evidence after renaming.
7. As a student, I want every app screen to have a descriptive browser tab title, so that
   I can switch between the library, source review, and a quiz.
8. As a visitor, I want accurate search descriptions for public pages, so that I can tell
   what the home page and the sample offer.
9. As a student, I want the page metadata for private study screens to protect my uploaded
   material and study activity.
10. As a student, I want all three difficulties to support a mix of response formats, so
    that I can practice unfamiliar controls while working through approachable concepts.
11. As a student, I want hard questions to require stronger clinical judgment, so that
    increasing difficulty changes the reasoning I practice.
12. As a nursing student, I want dropdown cloze questions, so that I can connect multiple
    clinical findings or decisions in a single response.
13. As a nursing student, I want a case study with a shared patient chart, so that I can
    apply clinical judgment across related questions.
14. As a nursing student, I want a bow-tie question with an assessment and nursing notes,
    so that I can identify a likely condition, choose two interventions, and choose two
    parameters to monitor or evaluate.
15. As a student, I want to answer bow-tie and cloze questions with a keyboard or phone, so
    that I can complete them using my preferred device.
16. As a student, I want item-level feedback and source-linked rationale after submitting
    an answer, so that I can understand which choices or fields need review.
17. As a student, I want partial credit on eligible structured items, so that my result
    reflects the parts I answered correctly.
18. As a student, I want legacy quizzes and attempts to open with their saved formats and
    grades, so that I can continue using my existing study history.
19. As a developer, I want validated data and exhaustive question handling, so that adding
    a format produces type errors where a renderer or grader needs to change.
20. As a developer, I want debug logs ignored and excluded from version control, so that
    local diagnostics do not become repository content.

## Implementation Decisions

### Code quality and repository hygiene

- Apply strict checking to first-party TypeScript in the app, server code, scripts, and
  test fixtures. Eliminate authored `any`, `unknown`, corresponding permissive schema
  nodes, implicit `any`, and double assertions used to bypass type checking.
- Use typed domain models and discriminated unions for saved questions, answer input,
  answer keys, and feedback. Validate external JSON and database payloads before the app
  uses them. Define closed JSON structures and operation-specific data contracts at
  serialization boundaries. Keep TypeScript's safe default for caught exceptions and
  narrow them with runtime checks.
- Replace broad database test casts with a typed query interface that test adapters
  implement directly. Add type-aware CI checks for the policy and run them with the
  production type check.
- Ignore the repository-root `debug.log` and applicable development debug-log patterns.
  The published branch currently has no tracked `debug.log`. The local log is untracked.
  Add a tracked-file check and remove any accidentally tracked log with a targeted change.
- Validate successful browser API responses with endpoint schemas before React Query
  caches them. Invalid JSON or a mismatched shape must produce a request error. Replace
  generic response casts and type the outgoing payload for each operation.

### Source diagram review

- Keep Previous image and Next image mounted while a diagram loads or fails. Preserve
  keyboard focus and announce the loading and error states. Continue to provide controls
  for moving between images after a failed request.
- Index supported slide images on first review for new and existing PowerPoint decks.
  Store derived images privately and authorize each request against the source owner.
  Serve later requests without downloading the original deck. Bound the indexing work
  and coordinate concurrent requests for the same source. Preserve slide and image order.
  Replacements receive a new source ID. Retain older diagrams for existing citations.
  Decks that exceed the indexing budget use bounded, single-slide extraction.

### Home, sample, and source naming

- Make the opening screen explain what the product turns into practice, what the learner
  does in a ward, and what they get after answering. Use the existing study library and
  sample links as the primary actions. Fit the most important explanation and first action
  near the top on small screens.
- Use the same ward question layout, feedback presentation, and supported controls in the
  sample and saved play. Give the sample a curated local fixture. Share presentation and
  grading logic while keeping the sample playable anonymously.
- Put **Rename** on each uploaded material's action row. Prefill the current title, allow
  cancel, and show an inline error if save fails. Trim input and apply the current title
  length rule. Use the same rename capability for other materials that have display titles.
- Rename changes display metadata only. The source ID, binary file, extracted sections,
  selection state, and citation positions stay attached to the same material. Display the
  current title in owner-authorized views where the source can be resolved. Retain the
  citation's saved title as the historical fallback. Validate ownership on every rename.

### Browser metadata and public SEO

- Define a unique title and useful description for each rendered screen. Cover home, sample
  ward, study library and sign-in, solo ward map, saved ward attempt, source review, study
  plan, and not found. Brand titles consistently. A redirect-only route uses the destination
  page's metadata.
- Use public canonical URLs and include only public pages in the sitemap. Keep private and
  user-specific pages out of search indexing. Give them distinct, generic metadata that
  omits uploaded titles, exam dates, answers, and account identifiers.

### Quiz difficulty and formats

- Keep Easy, Medium, and Hard as reasoning levels. Easy emphasizes clear cues with
  limited steps. Medium introduces prioritization and comparison. Hard uses multiple
  interacting cues, plausible alternatives, and multi-step decisions. Choose the response
  format based on source support and the skill being tested at every level.
- Proposed first-release formats are multiple choice, select-all-that-apply, dropdown
  cloze, and bow tie. A case study is a shared patient scenario with ordered linked
  items, each using a supported response format. Preserve the patient's timeline and
  show one item at a time. New information can appear at the appropriate step.
- Each bow-tie item presents a patient assessment and nursing notes. The response has one
  likely condition, two distinct interventions, and two distinct monitoring or evaluation
  parameters. Each group has its own labeled choices. Provide a keyboard-operable selection
  path and a stacked layout for narrow screens. Show separate feedback for each group.
- Each dropdown cloze blank has its own label, option IDs, and answer key. Support more
  than one blank in a question. Shuffle only independent choices. Keep the order of blanks,
  patient events, and linked case items stable when students resume or replay a ward.
- Write questions grounded in the supplied sources. Prefer nursing priorities, clinical
  cues, safety, patient teaching, and the reasoning behind decisions when the material
  supports those topics. Give each item a rationale, an actionable tip, and verified
  references. Publish supported case items and flag material that could not support a
  requested format.
- Proposed policy for short responses keeps existing saved items playable with their
  rubrics and removes short responses from the new-generation mix by default.

### Grading and saved history

- Grade locally using validated stored answer keys. Use one scoring unit per question,
  including each linked item in a case study. Aggregate earned accuracy across scored
  items and show a normalized percentage for quizzes of different lengths.
- Proposed partial-credit rules use full or zero credit for multiple choice, one share per
  correct cloze blank, and one share for each correct bow-tie key across the five selections.
  For select-all-that-apply, subtract incorrect selections from correct selections, floor
  at zero, and divide by the number of correct options. Bound every item between zero and
  full credit.
- Keep the game score distinct from normalized accuracy. The recommended scoring policy
  awards the existing count-up speed bonus only on fully correct timed answers. Use
  the existing 80% accuracy threshold for ward unlocks. Include partial-credit breakdowns
  in results and missed-concept diagnostics.
- Version the new format and scoring contracts at persistence boundaries. Preserve saved
  question revisions, submitted answers, and existing awarded points. Reject malformed
  format payloads, impossible answer keys, duplicate selections, and missing case links
  before publication or scoring. Practice and study-plan evidence must account for partial
  mastery without treating an unscored legacy response as a miss.

## Testing Decisions

- Use the existing authenticated API and database integration tests for owner-only rename,
  citation continuity, versioned scoring, assignment of partial credit, adaptive progress,
  concurrent submit, and old quiz compatibility. Assert observable outcomes through the
  public contracts.
- Use deterministic generation fixtures for valid and invalid cloze, bow-tie, and case-study
  payloads. Verify answer keys stay private until submission and malformed items stay out
  of published quizzes. Use a synthetic deck for a live generation smoke test.
- For the proposed grading rules, assert that a select-all response with two correct
  selections and one distractor against three answer keys earns one-third credit. A cloze
  response with two correct blanks out of three earns two-thirds. A bow tie with an incorrect
  condition and all four action and evaluation keys correct earns four-fifths. Partial
  responses earn zero speed points under the recommended policy.
- Use the existing browser suite for the home-to-sample path, rename, case progression,
  feedback, replay, and browser metadata. Exercise phone, tablet, and desktop. Test
  keyboard-only completion of cloze and bow tie, focus on errors, and paused/resumed cases.
- Check metadata on public and private routes, verify the public sitemap contents, and
  check that private descriptions stay generic. Keep automated accessibility results
  separate from a manual screen-reader check.
- Run the repository type and log checks in CI together with the existing build and tests.
- Exercise successful API responses containing malformed JSON and invalid field types.
  Verify the browser shows a request error and can recover with a valid response.
- Navigate between slide images with the keyboard across loading and error states. Verify
  focus remains on the control and each state has a screen-reader announcement. Verify
  derived images are owner-only and repeated requests reuse the stored image.

## Out of Scope

- Exact replication of a proprietary exam interface, exam bank, or its scoring service.
- Training a model or introducing AI-based grading.
- Automatic transcription of cropped or unreadable attachment text.
- Live multiplayer, public scoreboards, and changes to account management.

## Further Notes

- The screenshot begins partway through its format list. The visible references include
  dropdown cloze, a case study, select-all-that-apply, and partial credit. The direct request
  adds bow tie and supplies its required groups. Unseen formats remain pending confirmation.
- The screenshot's fixed two-point, 100-point example would require 50 equally weighted
  questions. The recommended policy uses normalized accuracy to accommodate the current
  variable-length quizzes and a separate speed score. The scoring choice is pending confirmation.
- The new-generation policy for short responses is pending confirmation.
- Use the existing browser and authenticated API boundaries for this implementation.
  Ship code hygiene, home and sample parity, metadata, source rename, and the question
  formats as separately verifiable slices.
- The exam-format references inform terminology and item structure. Ward Rounds will use
  the product rules above for grading and difficulty. [NCSBN RN Test Plan](https://www.ncsbn.org/public-files/2026_RN_Test%20Plan_English-F.pdf)
  and [NCSBN NGN item structures](https://www.ncsbn.org/public-files/NGN_Spring21_Eng.pdf).
