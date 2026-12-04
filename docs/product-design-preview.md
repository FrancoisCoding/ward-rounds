# Product design preview

This is the review slice for [spec #45](https://github.com/FrancoisCoding/ward-rounds/issues/45).
The owner approved the preview by merging PR #46. The reviewed homepage and shared styling
now back the real product; the preview remains explicitly illustrative. Authentication
presentation and account/profile work remain outside this redesign.

## Review surfaces

- Homepage: `/design-preview`
- Dashboard: `/design-preview?screen=workspace`
- Materials: `/design-preview?screen=workspace&section=materials`
- Empty workspace: `/design-preview?screen=workspace&set=empty`

All history, study sets, jobs, and recommendations are explicitly illustrative. No account data
is read and no file, generation, rating, or scoring request is sent by preview interactions.
Selecting a file only displays its name locally. Links to the existing sample, library,
Discovery, and policies open their real product destinations.

The layout preview includes sidebar/drawer behavior, navigation and study-set context, task
expansion, number changes, separate score units, an accessible history table, vocabulary reveal,
and an empty state. The charts use labeled example values, not a production insights endpoint.
Real history contracts, completed component integration, and migration of existing surfaces
come after the owner reviews this preview, as agreed in the interview.

## Design contract

Warm clinical editorial: a compact product-led homepage and a useful study workspace.
Retain the heartbeat identity and forest/ivory family. Use Manrope throughout the preview,
flat surfaces, a 4px spacing base, 6px control radii, 12px substantial card radii, and few shadows.
Marketing has more compositional variation; questions and study controls remain calm.
The primary action is opening the study library; sample play is a subordinate path.

Core colors are primary #215941, forest #103B31, canvas #F4F6F0, paper #FFFEFA,
text #182C28, muted #51645B, and border #DCE4D8. Mint is supporting color, not a new brand palette.
Typography uses 16px body, 14px dense content, 12px metadata, and responsive headings.
Manrope is self-hosted by the installed font package; no browser font-service request is needed.

The actual product preview uses the existing authored sample question and its rationale.
No invented testimonials, customer counts, claims of clinical outcomes, or student avatars are used.
The Ward Rounds heartbeat and wordmark remain the identity; the large generic illustration is
replaced by product content. The public footer retains the approved policy destinations.

## Component sources and adaptations

- [shadcn/ui](https://github.com/shadcn-ui/ui), MIT: Base Nova Sidebar, Sheet, Tooltip,
  Separator, Tabs, Dropdown Menu, Alert Dialog, Chart container, and Table. Source aliases use existing project utilities and primitives.
  Icon placeholders resolve to the existing Lucide family. The drawer breakpoint is 1024px.
  Global keyboard shortcuts and sidebar cookie writes were removed; toggle controls remain
  focusable. Touch-target sizes and mobile navigation labels were adapted.
- [NumberFlow](https://number-flow.barvian.me/), MIT: actual numeric transitions in the example
  insight card. Explicit application motion mode drives its animation prop, including immediate
  cancellation; a static restored value is not an earned score event.
- [Beautiful UI](https://www.beautifului.dev/), MIT source repository: task/insight density and
  expandable detail patterns are design references. Demo scripts simulate progress on timers;
  those simulations are not imported. Prototype statuses are explicitly examples.
- [Aceternity](https://ui.aceternity.com/components/file-upload): free upload interaction and
  footer composition are visual references. No Pro source was copied. Production component
  integration uses a native file picker and component-local drag/drop handlers on the existing
  resumable upload pipeline; no motion or dropzone dependency is added.
- Manrope: SIL Open Font License, distributed with the font package.

The shadcn source license is retained in `docs/licenses/shadcn-ui.txt`. No new tracking service,
AI call, or runtime asset-generation integration is used.

## Review and rollout

The owner approved the concrete homepage and dashboard by merging PR #46.
The preview remains unlinked from public navigation and excluded from indexing. The preview
and navigation rollout do not complete the entire production redesign. Later work must preserve the existing auth refresh,
file limits/resumability, grading, case secrecy, audio/motion independence, and review schedules.

Rollback can revert the presentation and navigation commits without touching student records.
No database migration is included in these slices.

## Application navigation rollout

The study layout now owns account-scoped query caching and the shared sidebar. Materials and
Quizzes use separate `view` URLs; existing `/study?setId=...` links open Materials. Vocabulary,
Progress, source review, and quiz editing retain their existing routes and authorization checks.
The sidebar preserves their validated study-set context. An explicit unavailable set never
silently falls back to another course. Discovery retains the context through search and paging,
while signed-out Discovery keeps public navigation.

Overview recommendations come from the existing study-plan endpoint. Opening a recommendation
does not mark it complete. No preview data appears in the live workspace. NumberFlow displays
actual source counts and obeys the existing motion provider. Policy destinations remain available
in a compact footer. Page identity is deduplicated only within a server render using React cache;
API ownership checks and session-refresh middleware remain in place.

## Delivery status

The remaining overview and quiz-focus requirements are implemented. Final merge and deployment
are gated on the PR's CI and hosted checks. The acceptance evidence below covers the full redesign;
account/profile work and login/signup redesign remain outside spec #45.

## Generation tasks and file uploads

Quiz history uses compact rows for the backend's queued, processing, completed, failed, and
cancelled states. Expandable details expose saved timestamps and request IDs, without fabricated
substeps, percentages, or estimates. Retry, cancel, and delete use shadcn menus; deletion uses a
focus-managed Alert Dialog with the safe action focused first. The original request identities,
recovery thresholds, selected sources, difficulty, and deletion semantics remain unchanged.

The upload surface supports one file at a time through browsing or local drop events. It validates
file type, nonempty content, and the existing 50 MB limit before submission, displays the chosen
file with size and removal, and retains it after failure. Retry keeps the original upload ID and
resumes the existing transfer or skips an already-stored file. Progress percentages come from
actual transfer callbacks; source processing is indeterminate after transfer completion. Source
replacement, rename, selection, and slide/page references remain unchanged. Native file input
resets and focus use its element ref; no document/window interaction handlers are added.

Aceternity's free upload composition and Beautiful UI's compact task/detail presentation are
visual references. Their demonstration timers, simulated work stages, and additional runtime
libraries are not copied. The new shadcn primitives retain the existing MIT attribution.

## Saved-number presentation

NumberFlow now displays saved quiz accuracy, speed, and total points; disclosed streaks;
vocabulary due/new/review counts; source counts; and public quiz likes. It consumes existing
validated responses and never submits an answer, awards points, or changes review schedules.
Timers and explanatory mark text stay static. The shared presenter starts motion-free, obeys
Full/Reduced/Off explicitly, stops internal shadow-DOM animations when motion is reduced or off,
and renders restored values immediately. Decorative digits are hidden from assistive technology;
a single formatted text value updates once with each saved response. Likes retain an accessible
live status, while vocabulary self-ratings remain separate from quiz grades.

Patient cases retain their existing disclosure boundaries. Only server-disclosed totals and
streaks reach the presenter; interim responses reveal no marks or numeric rewards. Score columns
keep their existing grid allocation, and counters use tabular numbers to avoid shifting controls.

## Comparable practice history

Progress now has a private, validated `/api/study-sets/[setId]/history` contract. It reads the
full 7-, 30-, or 90-day window using the server UTC clock, with no recent-scoreboard page limit.
Every query checks study-set and quiz ownership. Only completed attempts with an accuracy score
are included. Future timestamps, unfinished attempts, unscored review, and vocabulary ratings
are excluded. The response keeps revision, captured question range, timing, and scoring version
in separate cohorts; saved scores are never recalculated or copied into another score table.

The UI defaults to the current revision and explicitly labeled Timed mode. Historical revisions,
Untimed mode, captured wards, and earlier scoring rules remain inspectable. Selected quiz/ward
context survives date-window changes and URL reloads. Filter navigation is serialized to avoid
rapid selections overwriting one another. Filter controls retain focus during data refresh,
and the results table keeps its expanded state while stale charts are replaced by a loading state. A missing result does not become a zero score, and a
single result is explicitly described without an improvement claim. Accuracy and game points
use separate charts/scales, and earlier accuracy-only scoring never invents points.

Charts are lazy-loaded on Progress using the adapted shadcn Chart container and pinned Recharts
3.11.3. Charts remain static under every motion mode; actual result changes use the existing
NumberFlow presenter. Keyboard/touch chart inspection and an expandable shadcn results table
provide exact, locally formatted completion times and units. Empty, loading, error, reset, and
retry states are included. The history read index changes no student data and has been applied
using the existing migration workflow. Source attribution is retained in `docs/licenses`.

Rollback can remove the history UI/API without removing attempts. The optional read index may
remain safely in place; existing grading, recent scoreboards, and study-plan contracts are
unchanged. The implementation does not perform a rescore or backfill fabricated results.


## Saved-work overview and focused play

Overview reads saved metadata through the private, no-store
`/api/study-sets/[setId]/overview` endpoint. Every query is constrained to the account and selected
study set. The primary action resumes the newest-started unfinished ward by its exact attempt ID,
then prioritizes due vocabulary, a ready quiz, quiz creation, or adding material. Saved responses
and pinned revision are shown without answers, grades, or case feedback. Due counts exclude new,
future, suspended, and locally buried cards, using the owner's saved review timezone.

Study-plan rows remain recommendations; viewing them never completes a task. Due vocabulary
appears once, separate from quiz grades. Recent work lists up to five saved sources, completed
quizzes, and vocabulary decks by creation date, with real links to their existing private pages.
Loading, unavailable, empty, and retry states do not substitute sample records.

Solo, published, and sample quizzes now use a scoped presentation context during active play.
Site browsing recedes to an explicit exit and motion settings. Public quiz metadata, comments,
and leaderboard remain mounted but hidden until results, preserving comment drafts. The full
footer recedes to compact Help & policies access. Mute remains visible, with optional ticking and
volume under Sound options. Existing sound, timer, question, and attempt components stay mounted;
opening controls performs no grade, reward, or attempt mutation. Results restore full navigation.
Exiting a saved ward returns to its map; existing saved-attempt and pause semantics are retained.

Rollback may remove the overview read endpoint and presentation context without touching stored
attempts, source data, review schedules, or grades. No database migration is needed for this slice.

## Acceptance evidence

- The owner reviewed the isolated preview and merged PR #46 before production rollout.
- Playwright covers desktop, tablet, and phone navigation, study-set context, deep links,
  keyboard focus, menus, drawers, empty/error recovery, and responsive layouts. Overview and
  focused quiz screenshots were also visually inspected.
- Overview database checks cover ownership, exact attempt identity, bounded recent work,
  ready-quiz fallbacks, local-day due eligibility, withheld marks, and read-only behavior.
- Upload tests cover 4 MB and 7 MB decks, slide references, invalid/oversize files, interruption,
  retained-file retry, source selection, replacement, and rename.
- Regression coverage includes job status/recovery/actions, NumberFlow restore and interruption,
  patient-case disclosure, scoring, partial credit, saved timers, audio preferences, public
  leaderboards, and complete-window history with comparable cohorts and accessible tables.
- Vocabulary tests preserve flip/reveal/preview behavior, metadata and secondary deck tools,
  exactly-once ratings, schedules, due counts, coverage, and exports.
- Auth/session refresh, Google sign-in, revocation cleanup, source/privacy boundaries, metadata,
  moderator access, and approved trust copy remain under the regression suite.
- Automated axe, keyboard, overflow, type, repository-quality, production-build, database,
  and dependency-audit checks support this delivery. These do not constitute spoken screen-reader
  or physical-device certification. Hosted checks and final counts are recorded in the PR.
