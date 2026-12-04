# Quiz builders and playback reliability: delivery record

Tracking specification: [issue #52](https://github.com/FrancoisCoding/ward-rounds/issues/52).

## Editable builder materials

Quizzes and Vocabulary show the confirmed selected material titles and a Change materials dialog.
Both use the same account-scoped study cache and existing owned-source selection endpoint as the
Materials page. The vocabulary builder no longer nests a separate query provider around its
library; review/detail providers retain their existing behavior.

Selection feedback appears immediately while saving. Other selection controls and generation are
blocked until the write and confirmation read finish. A failed intended selection stays available
for exact retry across in-app navigation between builders. Completed mutation records are replaced
on the next selection write; unresolved intent remains within this account's cache lifetime.
Reload starts from confirmed server data. Signing out or changing accounts clears the study cache.

Generation submission is also shared across builders: selections cannot change while a queue
request is being confirmed, including after navigating to another builder. Once queued, future
source changes remain possible and do not change that job's captured sources or retry identity.
Explicit course links also remain usable while the course list is temporarily empty, rather than
incorrectly opening the new-course form. Empty/unreadable/oversized selections, source reads in
progress, unavailable reads, and unresolved
writes cannot enable generation. Existing file limits, extraction, job handling, and backend
ownership/idempotency behavior are unchanged.

Validation uses real account/course/source API flows with delayed or failed selection requests,
retries across both builders, confirmed-source capture at submission, source changes on Materials,
reload, empty/unreadable/error recovery, keyboard dialog focus, axe, and responsive screenshots.
The existing full browser regression suite also covers auth/session privacy, source replacement,
rename, job recovery, cases, vocabulary reviews, exports, and publication. Final checks and counts
are recorded in the implementation PR.

Rollback removes the shared picker/hook, restores the previous source-query consumers, and restores
the vocabulary library provider. It requires no schema or saved-data changes.

## Continuous run audio and cleaner feedback

Music now follows run activity and explicit pause, independently of a question's ticking state.
Answer submission, save failures/retries, feedback, and question remounts do not stop or restart
its loop. Howler retains the current in-page position across pause/resume; completion and exit
stop playback, and existing mute/volume and silent-retry controls remain independent of motion.
Starting decoded loop playback is gated on asset readiness, so repeated gestures before loading
cannot queue overlapping music copies. No new wait is introduced before answering.

Run ownership is registered by saved solo, public, and sample gameplay. Ticking remains scoped
to unanswered timed questions and stops during submission, pause, or completion. A resumed page
still needs a user gesture for sound. Resuming a saved paused timer can supply that gesture.
No timer, answer, scoring, grading, or case-disclosure contract changes in this slice.

Heartbeat/sensor SVG decorations are removed from correct/incorrect/partial feedback, intermediate
case acknowledgments, and results. An entrance trace is shown only on an unanswered first question;
branding and heartbeat loading remain. Point and streak feedback stays compact and an otherwise
empty reward container is not rendered. Completion labels, focus, partial-credit details, and
review controls remain available under every motion preference.

Browser checks observe decoded Web Audio scheduling through sample completion/replay and private
save delays, save failure/retry, question changes, explicit pause/resume, mute, and completion.
They also delay music loading and repeat gestures to verify a single background loop. Existing
public play, motion, keyboard, axe, loading, timer, and disclosure regression checks remain in place.
Rollback can revert this run/question lifecycle separation and presentation cleanup without
changing stored data. Final check counts and hosted validation are recorded in the PR.

## Complete saved answer review

Completed private wards, public quizzes, and the sample now list every available saved answer in
question order, including correct answers. Expand a row to see the saved response, original key,
rationale, study tip, and partial-credit detail. Private review keeps source links and rationale
highlights; sample references remain plain text, and public review never exposes private sources.
Patient charts and stage updates accompany linked case items.

The additive completed-review response is available only after completion. It projects the pinned
quiz revision and saved grades without regrading, starting clocks, or writing attempt data. Case
disclosure is checked against the full quiz before selecting a ward range. Ungraded short responses
remain self-review, and historical rubric grades retain their original details. Current source
titles are resolved only for the owner, with the stored title retained after source deletion.

Rows load annotation controls on first expansion and retain them after closing. Missing saved
answers and older responses receive explicit availability messages; the legacy partial-credit
subset is labeled **Items to revisit**, rather than presented as a complete review.

Validation covers a five-question ward with only one legacy revisit item, all question formats,
revision changes, reloads, unchanged database rows, ownership, public citation stripping, and
unfinished case disclosure. Browser checks cover full sample/private/public review, restored
public results, private highlights, keyboard play, axe, and phone/tablet/desktop layouts. Local
validation passed 192 browser checks, 59 data tests, type and quality checks, production build,
and the production dependency audit. Hosted checks are recorded in the implementation PR.

Rollback removes the additive completed-review projection and result component without changing
saved answers, grades, database schemas, or quiz revisions. Source excerpt quality remains a
separate specification requirement.

## Sign-in layout readiness

The first hosted review run exposed an intermittent existing study-set creation failure. Password
sign-in had updated client session data before refreshing the account-keyed server layout, briefly
showing a study form that could remount and erase newly typed input. Sign-in now retains its loading
state through the refresh and exposes study input only inside the authenticated layout. The query
cache still resets between accounts.

A delayed-refresh browser regression fails against the old behavior and passes at every configured
viewport. The original phone creation/upload/replacement flow also passed ten repeated runs after
the fix. This correction is committed separately from completed answer review. Final full-suite
and hosted results are recorded in the PR.

## One prominent Points total

Saved solo and public gameplay use one shared shadcn score card labeled **Points**, with the
existing NumberFlow value. At desktop widths the card sits beside the question; on phones and
tablets it sits above the question in reading order. The mobile card uses a compact horizontal
layout so the total stays large without pushing answer controls down unnecessarily. Question
content retains its usable width, and the surrounding practice container expands only during
scored gameplay.

Completion places one saved total before answer review and retains accuracy percentage, full
review, and score history. Separate accuracy/speed/total tiles and public completion subtotals are
removed. Partial-credit feedback uses percentage credit and keeps its detailed explanation. The
scoring formula, timers, speed awards, leaderboard ordering, and unlock thresholds are unchanged.

Only disclosed totals are passed to the score card. It stays mounted across question changes,
uses immediate static restore, and honors Full, Reduced, and Off through the existing shared
number component. Pending patient-case answers cannot change its number or live announcement.
Sample play and historical runs without totals receive no invented value; zero-scored-question
self-review also omits the score card even if the response includes a zero total.

Browser checks cover one primary value, responsive placement and question width, no horizontal
overflow, answer saves, reloads, replay reset, completed totals, motion changes, case disclosure,
keyboard controls, and axe. Additional cases cover unscored and historical play and completion.
Desktop and phone screenshots are reviewed, and final local/hosted counts are recorded in the PR.
Rollback reverts this presentation slice without migrations or changes to saved grades.

## Remaining specification work

- Normalize mismatched control backgrounds and complete route/layout skeleton coverage.
- Add the source-grounded paired medication question format through generation, grading,
  editing, publication, and completed review.
- Improve reference excerpts and extracted text quality.
- Resolve avatar PR #21 against current main and move the working account menu to the sidebar.

Issue #52 remains open until all of its requirements and acceptance checks pass.
