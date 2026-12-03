# Patient scenarios and vocabulary verification

## Delivered behavior

- Private scenario generation with fixed priority-action, diagnosis, and continued-care stages.
- Exam-mode disclosure enforced by the server, including resume and history responses.
- Version-pinned attempts, deterministic partial credit, optional count-up timing, and replay.
- Private basic, reverse, and cloze vocabulary cards generated from verified source references.
- Note edits, suspension, deletion, search, metadata editing, and generation of remaining concepts.
- Versioned FSRS scheduling, daily preferences, sibling spacing, and idempotent review saves.
- Source-batch checkpoints, provider fallback, partial results, retry, and cancellation.
- Scenario diagnostics and separate due-vocabulary tasks in the private study plan.
- Anki-compatible Basic and Cloze text export with a guide and no transferred review history.

The implementation follows [the specification](patient-scenarios-and-vocabulary-spec.md)
and is tracked by [issue #30](https://github.com/FrancoisCoding/ward-rounds/issues/30).

## Verification evidence

Verified on December 2, 2026:

| Check | Result |
| --- | --- |
| Complete Playwright suite | 105 passing checks across desktop, tablet, and phone |
| New activity browser flows | Nine passing checks, including keyboard interaction and axe |
| Database and domain suite | 49 passing tests, including eight activity tests |
| Type checking and production build | Passed |
| Repository type and debug-log checks | Passed |
| Dependency audit | No vulnerabilities reported |
| Live Gemini generation | Synthetic vocabulary and a complete three-stage scenario generated |
| Provider recovery | Lightweight fallback verified; earlier batches survive later failures |
| Private database access | Guest and authenticated direct reads denied on all five new tables |
| Visual review | Desktop and phone activity screens inspected |

The activity tests cover delayed results, wrong-answer progression, saved responses, duplicate
submits, private access, pause/resume elapsed time, source grounding, duplicate concepts,
review idempotency, sibling spacing, content resets, metadata preservation, export escaping,
source ownership, job request IDs, batch-failure recovery, and draining long decks through
provider fallback waits.

## Anki import verification

Anki 26.9.5's actual import engine loaded the generated files into an isolated temporary
collection. The Basic file created two notes/cards for forward and reverse recall. The Cloze
file created one note/card. Reimporting the unchanged files created no additional notes.
The fixture included Unicode, comparison symbols, quoted text, line breaks, tags, and source
labels. The check did not alter a user's Anki collection or install an application dependency.

## Deployment and rollback

The additive study-activity migration is applied to the configured Supabase database. The
server scopes operations to the authenticated owner; table grants and ownership constraints
provide additional protection. Existing quizzes retain their generation and saved-play rules.

The separate activity rollback script removes activity data. Apply a compatible application
rollback and take a database backup before using it. Existing quizzes are outside its scope.

## Verification limits

Browser acceptance verification uses Playwright, following the requested tool choice.
Keyboard, accessibility-tree, visual, and axe checks do not establish every spoken
assistive-technology combination. No complete spoken screen-reader certification is claimed.

Generation was smoke-tested with synthetic material, not a student's lecture or real patient
records. Source quotations and payload validation do not independently establish the clinical
correctness of every model-written explanation; the source review workflow remains available.
