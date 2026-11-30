# Nursing quiz pilot specification

## Problem Statement

Students preparing for nursing exams have course materials spread across slides, readings, and
handwritten notes. Turning those materials into realistic practice takes time. After a quiz,
students need to know why an answer was wrong, where to review it, and what to practice next.

## Solution

A private, responsive study site turns selected course materials into a solo game set in an
original fictional hospital. Students progress through wards, answer patient-centered questions,
and use immediate, source-linked feedback to prepare for the next attempt. Nursing students are the
pilot's primary audience. Other students can study from their own uploads.

## User Stories

1. As a prospective student, I want a playable sample ward so that I can try the game before
   uploading.
2. As a pilot student, I want a private sign-in so that I can access my study work on any device.
3. As a student, I want one study set per exam so that I can keep each exam's materials together.
4. As a student, I want to add materials over time so that I can include new lectures and readings.
5. As a student, I want to upload PPTX, PDF excerpts, and photos so that I can study my course
   materials.
6. As a student, I want to paste notes and objectives so that I can include material I received as
   text.
7. As a student, I want to select sources for a quiz so that I can practice a specific exam or
   topic.
8. As a student, I want unreadable pages flagged so that I can replace them or supply context.
9. As a student, I want generation status and recovery options so that I can return to a finished
   quiz.
10. As a student, I want to see coverage by objective so that I can fill gaps in my materials.
11. As a student, I want instructor questions preserved in order so that I can practice them as
    assigned.
12. As a student, I want a source-order review so that I can revisit the instructor's sequence.
13. As a nursing student, I want clinical cases so that I can apply nursing priorities and
    judgment.
14. As a nursing student, I want to trace mechanisms and compare findings so that I can reason
    through cases.
15. As a student, I want a choice of difficulty so that I can build up to more demanding answer
    formats.
16. As a student, I want topic or medication rounds so that I can study in short sessions.
17. As a student, I want an optional timer so that I can choose a pace that fits the question.
18. As a student, I want to pause and resume so that I can study across devices or in short breaks.
19. As a student, I want friendly feedback and a rationale so that mistakes teach me something
    immediately.
20. As a student, I want choice feedback and a rubric so that I can review mistakes and written answers.
21. As a student, I want source citations and test-taking tips so that I can verify and apply
    feedback.
22. As a visual learner, I want illustrated cases and enlargeable diagrams so that I can study
    visual cues.
23. As a student, I want to highlight rationale text so that I can review key lines later.
24. As a student, I want related supplemental notes so that relevant material outside the quiz
    stays findable.
25. As a student, I want a clear ward goal so that I can tell when I am ready to advance.
26. As a student, I want unlimited retries and missed-concept practice so that I can improve at my
    pace.
27. As a student, I want shuffled choices so that I can practice without relying on answer
    position.
28. As a student, I want adaptive rematches so that I can apply concepts in new scenarios.
29. As a student, I want progress by topic and skill so that I can identify weak areas.
30. As a student, I want an adaptive study plan and optional exam date so that I can pace my
    review.
31. As a student, I want to use assistive technology or a phone so that I can complete the full
    study flow.

## Implementation Decisions

- Build with Next.js, TypeScript, TanStack Query, Supabase Auth/Postgres/Storage, and server-side
  Gemini Flash. Use private storage and owner-scoped access for pilot data. Keep Gemini credentials
  in the server environment. Make the model configurable for the pilot.
- Preserve original files and extract addressable source sections. Use slide and page numbers for
  documents, image references for photos, and section references for pasted text. Preserve diagrams
  when they help explain a question. Surface partial extraction and permit a source to be replaced.
- Persist generation as a durable job with queued, processing, completed, and failed states. A
  student can leave during processing and return. Retries must avoid duplicate published quizzes.
- Record citations against the selected source revisions. Validate generated question structure,
  choice IDs, grading rules, and source references before exposing the quiz. Use instructor goals
  and emphasized concepts to prioritize practice. Report coverage gaps and verified supplemental
  material separately in the study flow.
- Preserve usable instructor questions and their relative order in first play and source review.
  If an original question needs an answer format outside the selected difficulty, preserve the
  original in source review and identify the supported playable adaptation. Flag ambiguous items
  for review. Generated questions can supplement the originals.
- Easy offers multiple choice. Medium can add select-all-that-apply. Hard can also add short
  responses. Award full credit for exact selection sets and show option-level feedback.
  Use the source-backed rubric for unscored short-response review.
- Persist quiz revisions, attempt order, submitted answers, grades, current position, and timing
  preferences. An attempt stays tied to its question revision. Handle repeated submissions and
  concurrent resume without duplicating progress or silently replacing a submitted answer.
- Clear a ward at 80%. Keep source review and missed-concept practice available at any score.
  Shuffle only order-independent items. Build adaptive rematches from missed concepts, fresh
  grounded cases, and a few previously cleared topics. Preserve useful question explanations when
  the answer fails to earn full credit.
- Derive topic and skill progress from saved attempts. Use recent evidence to prioritize study-plan
  tasks, link each task to practice or source review, and revise the schedule as performance
  changes.

### Build slices

1. **Sample ward.** Play an illustrated, untimed ward on phone or desktop. The curated quiz
   exercises all three answer controls and reveals feedback after submission.
2. **Private study sets.** Sign in, create an exam set, add sources, and select which to use.
   Saved files, metadata, and source sections are available only to the owning account.
3. **Grounded generation.** Follow status, inspect coverage, and open a finished quiz. Gemini
   produces validated questions, citations, and coverage. A saved job survives navigation.
4. **Saved ward play.** Select difficulty, optionally time a round, and resume on another device.
   Saved attempts enforce grade rules and unlock wards at 80%. Source order remains available.
5. **Review and replay.** Open sources, enlarge diagrams, save highlights, and choose a rematch
   or retry. Highlights persist, choices vary where appropriate, and fresh cases target misses.
6. **Progress and plan.** Identify weak skills and choose the next study task. The plan changes
   after new attempts and adjusts when an exam date is set.

Use Frontend UI Engineering for responsive components and interaction. Use API and Interface
Design for backend contracts and the implementation work on persistence, generation, and access.
Follow Implement and TDD slice by slice. Apply Accessibility Engineering to completed flows.

## Testing Decisions

There is no existing test suite. Use two proposed public testing boundaries. Tests should assert
observable results with fixed example outcomes independent of the implementation.

1. **Browser flows.** Use Playwright for the sample, upload-to-quiz, resume, replay, and study-plan
   journeys. This catches regressions in navigation, feedback, persistence, and responsive play.
   Use keyboard-only and assistive-technology checks alongside automated accessibility scans.
2. **Authenticated API.** Use integration tests for deterministic source fixtures, generation job
   retries, grading, ward thresholds, attempt conflicts, and isolation between accounts. Substitute
   deterministic responses at the Gemini provider boundary for routine tests. Use a separately
   configured live smoke test to verify actual Gemini output and Supabase integration.

Test on narrow phones, tablets, and desktop. Target WCAG 2.2 AA. Verify visible focus, logical tab
order, labeled controls and errors, accessible answer groups, announced quiz feedback, timed and
untimed play, text contrast, zoom and reflow, reduced motion, and keyboard access to source images.
Record automated checks separately from manual screen-reader and keyboard results.

## Out of Scope

- Live multiplayer, leaderboards shared between students, and instructor administration.
- Full-textbook digitization, video ingestion, and custom illustrations for every generated case.
- Public registration, billing, and a dedicated medical-school curriculum track.

## Further Notes

- See [solo scoring and future multiplayer](docs/solo-scoreboard-and-multiplayer.md)
  for the next play and scoreboard extension.

- The initial checkout is empty and has no configured issue tracker. This file is the local spec.
- Pilot validation uses representative deck, PDF, notes, diagram, and handwriting fixtures.
  Live integration verification requires a configured pilot Supabase project and replacement Gemini
  credential. Local deterministic checks can run independently of live provider access.
