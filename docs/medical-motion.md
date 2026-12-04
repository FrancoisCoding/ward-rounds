# Medical motion and quiz feedback

## Experience

Ward Rounds uses its existing palette for selection acknowledgments, saved-result rewards,
and ward readiness. Monitor traces remain in branding, loading, and the unanswered first-question
entrance. Following spec #52, they are removed from answer feedback, saved case responses, and
completion/results. Compact point acknowledgments and disclosed streaks remain without an empty
decorative card.
Question controls remain in place and immediately usable. All learning content is available
without waiting for an animation.

Navigation and gameplay expose Full, Reduced, and Off. Initial rendering is motion-free until
the validated preference is ready. Without an explicit choice, Reduced follows the device's
reduced-motion preference and Full applies otherwise. A saved explicit choice overrides that
default. Storage failure keeps the current choice in memory; unrelated cross-tab storage
changes do not replace it. Returning to the device default
resumes automatic changes. These settings do not affect audio mute, volume, or ticking.

Reduced removes travel, rotation, particles, and decorative transitions. Off also removes
loading pulses and card flips. Static progress, loading text, feedback, and review controls remain.
The preference applies to portaled controls as well as ordinary page content.

## Event and disclosure rules

- Reward bursts follow accepted local submissions and disclosed server results. Restoring
  saved feedback presents the result without treating it as new earnings or playing its cue.
- Consecutive fully correct scored answers form a run-scoped streak. Partial or incorrect
  scored answers end it; unscored reviews do not add to it. No additional points are awarded.
- New patient scenarios acknowledge saved intermediate responses neutrally. Grades, rewards,
  streak changes, future updates, and explanations remain withheld until all stages finish.
- Completed cases present the existing stage-level selections, deductions, rationale, and sources.
  Legacy attempts retain their versioned disclosure and scoring behavior.
- Personal improvements compare earlier completed results with matching revision/scoring and
  timing. Comparisons are scoped to the owner or public-run identity and contain only numbers.
  Public comparisons also exclude revoked and expired runs and use the existing scoring fingerprint.
- No comparable prior result means no improvement claim. Existing scoreboard history is preserved.
- Ward entrances are nonblocking accents. No unanswerable transition interval is introduced into
  a running question timer. No client animation-duration adjustment changes elapsed time.

## Explanations and accessibility

The explanation sequence displays existing chart or question context, the saved decision and
partial-credit breakdown, and the authored rationale. It does not infer a diagnosis, invent a
mechanism, or make additional Gemini calls. Its text stays readable throughout emphasis.

Replay explanation alternates the emphasis animation without remounting the content. Highlight
drafts, saved annotations, focus, answers, timers, and result sounds remain intact. Motion changes
also preserve revealed flashcards and pending ratings. Decorative SVG and point flights are
excluded from assistive technology; the authoritative result remains accessible as ordinary text.

## Performance and cleanup

Medical traces are bounded CSS/SVG effects. Intersection observers gate visible playback and
disconnect on unmount. Finished or interrupted effects do not restart as a fresh reward after a
mode change. Effects skipped in Reduced or Off remain skipped if Full is enabled later.
Point flights finish once and cannot restart through a preference toggle. Bursts and point
accents end within 1,200 ms, and components clear their timers.
There are no per-frame React updates, document-level interaction listeners, new animation
libraries, third-party trackers, animation downloads, or runtime asset-generation calls.

The audio helper retains its space when the first answer is selected, preserving control layout.
The same scripted phone interaction is profiled in Full and Off with sixfold CPU throttling;
traces and screenshots support comparison, not a physical-device frame-rate guarantee.

## Verification and rollback

Use the existing Playwright page/submission/review flows and database integration harness.
Coverage includes device defaults, explicit choices, reload, storage failure, immediate motion
cancellation, keyboard/touch use, axe, saved rewards, neutral patient-case stages, explanation
replay, highlight drafts, flashcard state, timer behavior, and comparison isolation.

No schema migration or score recalculation is needed. Optional streak and comparison fields
add only disclosed presentation data. Existing clients can ignore them. Reverting the application
commits removes motion without deleting quizzes, grades, history, highlights, or review events.

The approved requirements are tracked in [spec #40](https://github.com/FrancoisCoding/ward-rounds/issues/40).
Automated browser checks do not establish spoken screen-reader or physical-device certification.

## Profile observation

A local Chrome phone-viewport trace with sixfold CPU throttling measured answer-click to
visible-feedback durations of 268/228/226 ms with motion Off and 292/230/233 ms with Full motion.
The respective medians were 228 ms and 233 ms. The selected answer kept the same document
coordinates and dimensions in both modes. Viewport scrolling was measured separately from
layout movement. These samples describe one local scripted flow, not a cross-device benchmark.
