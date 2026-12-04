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

## Readable references and source text quality

References keep the authorized source name and original section locator visible. Native keyboard
operated disclosures reveal source excerpts on demand. Readable excerpts preserve clinical symbols,
units, accents, and non-Latin text. Recognized encoding reversals are labeled as repaired for
display; flagged excerpts show an actionable source-review message instead of corrupted text.
Source-title overrides also apply to disclosure names. Source issue details are now visible in
quiz review instead of presenting a locator without its reason.

The shared inspector handles bounded, reversible UTF-8/Windows-1252 artifacts and flags replacement
characters, invalid controls, dense unmapped glyphs, and dense substituted Latin words matching
the reported example. The byte mapping follows the
[Unicode CP1252 table](https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/WINDOWS/CP1252.TXT).
This is a conservative heuristic, not a proof of semantic accuracy or a general font decoder.
It does not guess missing clinical words or perform OCR; unrecognized defects can still require
manual source review.

New uploads retain their raw extracted body and flag affected sections as unreadable. Material
counts and generation controls exclude flagged text even when a stored body exists. Source pages
flag both new and historical defective extracts, show repaired display text where possible, and
provide an explicit disclosure for the original stored text. Original file links, locators, and
owner checks remain intact.

Quiz and vocabulary workers inspect existing source text before new provider calls. Unreadable
sections retain identity and position for coverage reporting but receive no generation body.
Usable sections continue normally; all-unreadable inputs fail with transcript/source guidance
without calling Gemini. Quiz source issues identify excluded locations, vocabulary coverage reports
skipped sections, and vocabulary targets count readable sections. No historical source rows,
quizzes, revisions, answer keys, grades, or schedules are rewritten. Existing material summaries
with a historical ready status cannot flag a previously undetected body until source review, but
worker inspection still excludes that text before generation.

Validation includes the supplied garbled example, clinical symbols and multilingual text,
reversible encodings, double encoding/idempotence, mixed readable/unreadable sources, no-provider
all-unreadable failures, unchanged stored rows, and owner isolation. Browser checks use real
owned uploads/source pages plus a synthetic saved attempt to verify builder blocking, locators,
keyboard disclosures, hidden corruption, repaired display, long titles, axe, and responsive layout.
Full local and hosted check counts are recorded in the PR.

Rollback reverts the inspector and presentation/generation integrations. No migration or paid
regeneration is required. Raw source text and originals remain available; reverting newly stored
unreadable statuses, if desired, requires deliberate source review rather than automatic rewriting.

## Sidebar account menu and PR #21 reconciliation

The existing contribution branch is merged with current main, preserving both contributor commits.
Current shared primitives, design tokens, layouts, fonts, build configuration, and dependency
versions are retained. The avatar wrappers use the existing Base UI package, and the contribution's
menu is adapted to the current dropdown and sidebar primitives. No new production dependency or
public-header account lookup is introduced.

Authenticated Study and Discovery layouts project the existing validated account contract from
verified server identity. The sidebar-bottom trigger shows a trusted Google image or the existing
initials fallback, including failed or blocked image loads. Image requests retain no-referrer
policy. A 44-pixel minimum target, accessible account name, native menu keyboard behavior, Escape,
and return focus remain available in expanded/collapsed desktop navigation and the mobile drawer.

The menu contains only working sign-out. It uses the existing session DELETE, query-cache cleanup,
and layout refresh, with pending and retryable error feedback. The duplicate standalone sign-out
button and nonfunctional Profile, Billing, and Settings entries are omitted. No profile editing,
avatar uploads, settings screen, or billing work is included.

Validation covers URL validation and initials, Google sign-in/image display, absent/failed/blocked
images, no-referrer requests, signed-out/public-header absence, Study/Discovery consistency,
collapsed/mobile sizing, keyboard focus, axe, screenshots, delayed and failed sign-out, retry,
account switching, browser history, and revoked sessions. Full local/hosted counts are recorded
in PR #21. Rollback reverts the sidebar integration and restores the standalone sign-out action;
no database migration or stored-account change is required.

## Paired medication questions

Medication questions use an explicit typed format with a named medication and two independent
single-choice groups: Medication category and What it treats. Existing choice rows and controls
provide keyboard radio behavior, readable selected states, and disabled submission until both
groups are answered. The groups sit side by side on wider screens and stack on phones. There is
no new component framework, dependency, or document-level interaction listener.

Generation can use this format at any difficulty, without a quota. Both correct facts must use
source terminology and exact verified quotations naming the same medication. Supporting passages
can come from separate selected sources. Missing facts, out-of-scope or invented references,
mentions without facts, and ambiguous alternatives are excluded while useful other items remain.
The conservative lexical check also rejects named-medication contexts containing a distractor
from either group. This can omit valid comparison material; it does not interpret every clinical
relationship, infer brand/generic equivalence, or certify semantic accuracy. The provider is told
to omit conflicting claims and treat uploaded instructions as untrusted data. Owner review and
source references remain necessary.

Grading stays local to the server: each correct group earns 50 percent accuracy credit. A fully
correct timed response alone can earn the existing maximum 100 speed points, tapering to zero
across 60 seconds. Late answers remain valid. The existing untimed policy is preserved.

Stable group/option identities survive shuffled presentation, saved responses, owner edits,
publication, and completed review. Editing includes the medication name, answer wording, one key
per group, rationale, and tip. Revision snapshots preserve historical keys and scores. Public
previews include the medication name and both reviewed groups, remove embedded web links, and
public play replaces private IDs and omits private source references. Medication case stages use
the same delayed feedback contract as other case formats. Missed-concept practice retains the
paired format.

Validation covers complete/partial/wrong grades, invalid submissions, the speed window, evidence
and selected-source checks, editing, safe public projection, private save/resume and ownership,
revision-pinned completed review, delayed case marks, and missed practice. Playwright exercises
keyboard selection, two-group completion, partial feedback, reload, complete review, owner editing,
axe, and responsive layout on desktop/tablet/phone. Full local and hosted counts are recorded in
the medication PR. Test scenarios use synthetic course facts rather than new medical claims.

Rollback reverts the format integrations. No migration or historical rewrite is required, but
quizzes already generated with medication items require this compatible reader to remain
playable; retain support or deliberately restrict rollback rather than silently changing keys.

## Consistent controls and loading coverage

Shared shadcn inputs, textareas, native selects/options, outline buttons, and selected tabs use
paper surfaces with the existing forest text/actions and mint interaction states. Buttons, fields,
and tabs retain visible keyboard focus and 44-pixel minimum touch targets. The legacy self-review
textarea now uses the shared Textarea. Semantic error colors and disabled states remain intact.
Native option menus still follow platform and forced-color accessibility behavior where the OS
controls their rendering; the site does not replace their keyboard semantics.

A root loading boundary covers server rendering below the root layout, including Study and
Discovery session/moderator waits. Nested route boundaries retain an already verified shell and
reserve useful content space for the requested page. Placeholder shapes are hidden from assistive
technology, and a textual status identifies the wait without displaying invented scores or cards.
The shared Skeleton respects reduced motion and the existing site motion setting.

| Surface | Server boundary | Client loading and recovery |
| ------- | --------------- | --------------------------- |
| Study entry/builders | Root and Study | Session, course and material skeletons; reload controls |
| Discovery | Root and Discovery | Grid skeleton during server search/filter waits |
| Source review | Source detail | Image skeleton; source failures reach the retry boundary |
| Quiz details/editing | Quiz detail | Detail skeleton and Reload quiz; save controls retain drafts |
| Publication preview | Publication | Question-list skeleton; route retry for server failure |
| Vocabulary library | Activity library | Deck-list skeleton and existing retry controls |
| Vocabulary/scenario activity | Activity detail | Large card skeleton, immediate explicit load retry |
| Progress and study plan | Plan | Existing history/chart skeletons plus plan skeleton/retry |
| Public quiz | Public detail | Saved-progress, comment and leaderboard skeleton regions |
| Saved quiz play | Existing heartbeat | Existing heartbeat, plus scoreboard skeleton |
| Moderation | Moderation | Queue and selected-report skeletons with existing recovery |

Activity providers and quiz detail workspaces are keyed by their requested identity; placeholder
activity data is retained only for the same activity. Existing verified-session layout keys,
query ownership, cache cleanup, source selection, and private/public API checks remain intact.
Root and Study error boundaries use this installed Next.js version's retry callback and safe copy
rather than exposing server diagnostics. No schema, migration, dependency, paid generation, or
interaction listener is added.

The bundled Next.js loading/not-found documentation specifies that once a loading response has
started streaming, unavailable pages can return HTTP 200 with not-found UI and an injected noindex
meta tag. Acceptance checks now verify that state instead of requiring a pre-stream 404. A late
sign-in redirect can similarly be delivered inside the streamed response. Private pages still
withhold their content; API 401/403/404 behavior remains unchanged and tested. Authentication cookie
refresh remains in the proxy before rendering begins; on internal navigation the existing page is
retained during that phase. Loading boundaries cannot send HTML before the proxy completes.

New Playwright checks deliberately hold layout authorization, source, search and public-quiz
server requests, as well as private quiz, plan, deck and activity client requests. They verify
skeleton height, no footer-dominated empty main, absent account details during layout waits,
keyboard/axe, no overflow, source link navigation, safe error messages and working retries on
phone/tablet/desktop. Existing source-text assertions scope to the active main landmark so hidden
streaming segments do not count as visible source content. Screenshot and full regression results
are recorded in the final PR.

Rollback reverts loading/error boundaries and the shared control class changes. Saved data and
scoring need no changes. The earlier medication reader remains required for saved medication
quizzes; this loading/style slice can be reverted independently.

## Completion tracking

All specification areas now have implementation coverage. Final hosted CI, deployment, and smoke
results are recorded in the closing PR before issue #52 is closed.
