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

## Remaining specification work

- Normalize mismatched control backgrounds and complete route/layout skeleton coverage.
- Add the source-grounded paired medication question format through generation, grading,
  editing, publication, and completed review.
- Separate continuous music from save/question/ticking lifecycle changes.
- Deliver complete revision-pinned answer review and improve reference excerpts/text quality.
- Show one large Points total and remove feedback/result heartbeat decorations.
- Resolve avatar PR #21 against current main and move the working account menu to the sidebar.

Issue #52 remains open until all of its requirements and acceptance checks pass.
