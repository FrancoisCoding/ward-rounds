# Ward Rounds public quiz discovery and experience specification

## Problem Statement

Students can generate and play their own quizzes, but they need a way to find practice from
other learners and decide which of their own quizzes to share. Owners need a separate page to
review answers and revise content. Quiz revisions must preserve the integrity of existing scores
and keep study materials private.

The interface needs a cohesive palette, clearer dropdown questions, and feedback that explains
partial credit. Players want audio they can control, and visitors need a reliable place to find
policies, contact support, and report problems.

## Solution

Give each quiz a dedicated detail page. Owners can edit privately and publish a reviewed
revision. Visitors can browse Discovery, search public quizzes, see high scores, and play as
guests. Signed-in participants can like, comment, save their runs, and choose to post a score.
Featured ranks recently popular quizzes over rolling seven- and 30-day windows.

Use one palette across the site. Put dropdown blanks in context and explain how each answer
earned its score. Add optional game audio and a shared footer that leads to the Trust Center,
policies, and support.

## User Stories

1. As a quiz owner, I want a new quiz to start private, so that I can review it before sharing.
2. As a quiz owner, I want **Open quiz** to open a dedicated page, so that I can inspect and
   edit a quiz without leaving it expanded in the study library.
3. As a quiz owner, I want to edit the title, questions, answer keys, explanations, and tips,
   so that I can correct and improve the quiz.
4. As a quiz owner, I want to add, remove, and reorder questions, so that I can control the
   coverage and flow of a quiz.
5. As a quiz owner, I want to preview exactly what will be public, so that I can check for
   copyrighted material and patient-identifying information before publishing.
6. As a quiz owner, I want notes, uploads, and private citations to stay private, so that
   publishing a quiz does not share the underlying study set.
7. As a quiz owner, I want to edit a published quiz privately, so that incomplete changes
   do not appear to visitors.
8. As a player, I want a run to stay on the revision I started, so that a published update
   does not change my questions or score during play.
9. As a quiz owner, I want to make my quiz private again, so that other people lose access
   through Discovery, search, and direct links.
10. As a former player of a quiz that went private, I want to keep my completed score in
    private history, so that I retain a record of my work.
11. As a visitor, I want to search and filter public quizzes, so that I can find practice
    suited to my topic and difficulty.
12. As a visitor, I want weekly and monthly popularity views, so that I can discover what
    other students are practicing recently.
13. As a visitor, I want to see a quiz description, author, and leaderboard before playing,
    so that I can decide whether to start it.
14. As a guest, I want to play without signing in, so that I can try a public quiz quickly.
15. As a signed-in player, I want to save my progress, so that I can resume an eligible run
    and review my results later.
16. As a signed-in visitor, I want to like or unlike a quiz, so that I can show appreciation.
17. As a signed-in visitor, I want to post, edit, and delete my comments, so that I can share
    feedback and manage my own contributions.
18. As a quiz owner, I want to turn comments off, so that I can manage discussion on my quiz.
19. As a visitor, I want a way to report a quiz or comment, so that I can flag an issue.
20. As a moderator, I want a report queue and removal controls, so that I can act on reported
    content and record the outcome.
21. As a signed-in player, I want to choose whether to share my high score and public display
    name, so that my score stays private until I opt in.
22. As a player, I want separate timed and untimed leaderboards, so that I can compare scores
    with players who used the same timing mode.
23. As a player, I want one best completed run counted per leaderboard, so that repeat play
    does not produce duplicate rankings.
24. As a player, I want scores from the same ranking revision compared together, so that edits
    to the questions or scoring do not make a leaderboard misleading.
25. As a student, I want numbered dropdown blanks anchored to the sentence, so that I know
    what each selection is answering.
26. As a phone or keyboard user, I want clear labels, focus, and completion state for blanks,
    so that I can answer without relying on the layout or a mouse.
27. As a student, I want to see what I chose, what was correct, and what earned or lost points,
    so that partial credit helps me study.
28. As a learner, I want consistent colors and text labels for game outcomes, so that I can
    distinguish correct, partially correct, and incorrect feedback.
29. As a player, I want quiet background music and brief game sounds, so that play feels responsive.
30. As a player, I want to mute audio and adjust ticking separately, so that I can study quietly.
31. As a visitor, I want a consistent footer with policies, contact, and accessibility resources,
    so that I know where to look for help or information about the service.

## Implementation Decisions

### Design system

- Consolidate page surfaces, text, actions, borders, emphasis, status, and focus styles into
  shared Tailwind tokens and shadcn components. Use the same tokens across the home page, library,
  editor, Discovery, sample, saved and public play, notifications, and footer.
- Use the proposed core palette below. Reserve amber for game emphasis and use distinct
  semantic tokens for feedback. Use labels and icons alongside color in gameplay and results.

  | Role | Color | Intended pairing |
  | --- | --- | --- |
  | Background | `#FCF8EF` warm ivory | Charcoal text |
  | Surface | `#FFFFFF` | Charcoal text |
  | Text | `#1F2927` charcoal | Warm ivory or white |
  | Secondary text | `#54645E` | Warm ivory or white |
  | Brand and primary action | `#134C46` deep teal | White text |
  | Game accent | `#E1AA46` muted amber | Charcoal text |
  | Correct | `#276246` on `#EAF5ED` | Label **Correct** |
  | Partial credit | `#805A19` on `#FFF1D6` | Label **Partial credit** |
  | Incorrect | `#892F39` on `#FBECEF` | Label **Incorrect** |

- Keep controls legible and operable at phone widths. Use visible focus indicators, 44 px
  touch targets, reduced-motion support, and WCAG AA contrast in interactive and animated states.

### Quiz detail, editing, and publication

- **Open quiz** navigates to an addressable detail page. The owner sees the quiz, answers,
  rationales, tips, and authorized references, with actions to edit, play, preview publication,
  publish, and make private. Visitors to a public quiz see its description, display author name,
  leaderboard, and Play action, plus engagement controls available to their session.
- Create an immutable quiz revision for each saved edit. Keep the current published revision
  live until **Publish update** succeeds. Display unsaved changes and keep the draft when saving
  fails. Detect stale saves from another tab and let the owner recover the draft. Let the owner
  edit the description, tags, and topic metadata used by Discovery.
- Validate all existing formats, group selection rules, answer keys, case order, and required
  rationales before accepting a revision. Use stable question and choice IDs where an item
  remains the same. Preserve legacy items, attempts, and awarded grades through the migration.
- Make new and existing quizzes private on rollout. **Publish** and **Publish update** show
  the exact sanitized view and ask the owner to confirm sharing permission and removal of
  patient-identifying information. Strip private source names, IDs, links, notes, files, signed
  URLs, and excerpts from the public data. The owner can edit the public wording before approval.
- Serve an explicit list of approved public fields from a public projection. Keep source
  materials and private versions within their owner authorization. Access to one public quiz
  conveys no access to its study set or other quizzes.
- Public play reveals the current item's key and rationale after submission. A guest gets a
  temporary play session. Signed-in players get persisted progress. Grade both on the server
  using the revision the run started on and the existing deterministic scoring rules.
- Making a quiz private or taking it down removes it from Discovery, search, the public
  leaderboard, and direct public links. End other players' active runs on their next server
  interaction and invalidate cached public responses. Preserve completed results in private
  history with a score and non-sensitive history metadata. Remove access to former quiz
  questions, answers, and explanations. The owner retains the private quiz and revisions.
  A moderation hold prevents republication until a moderator resolves it.

### Discovery, Featured, and community

- Search published quiz titles, descriptions, and tags using indexed PostgreSQL queries.
  Support difficulty and topic filters, deterministic pagination, shareable filter URLs, and
  empty, loading, and failure states. Discovery is indexable. Individual public quizzes stay
  out of the public sitemap and use noindex at launch.
- Show **This Week** and **This Month** controls in Featured. Default to the last seven days
  and use the last 30 days for the monthly view. Rank by distinct signed-in players with a
  qualifying completion in the window. Count the same player once per quiz per window.
  Use active likes from the same window as the first tiebreaker and a stable order thereafter.
  Include qualifying completions regardless of leaderboard opt-in. Guest runs, abandoned runs,
  private quizzes, and removed quizzes do not qualify.
- Require sign-in to like, unlike, or comment. Enforce one active like per account per quiz.
  Use a flat comment thread with pagination, owner controls to allow or disable comments,
  and author-only editing or deletion. Keep discussion attached to the quiz across revisions
  and flag the revision a comment referred to when that context is useful.
- Let visitors report public quizzes and comments. Give a moderator a private queue with reason
  categories, resolution actions, and an audit trail. Include an expedited intake path for
  reported patient identifiers or private material. Apply rate limits to public interactions
  and render user-entered discussion as text. Never display reporter identities to the public.

### Reporting and moderation implementation

- Visitors can privately report a public quiz or comment, choose a reason, and describe the
  issue. Failed submissions preserve the draft and reuse the same report ID on retry.
- Rate limits allow 20 reports per account or anonymous browser session per hour. Anonymous
  sessions use an HttpOnly cookie; reports store a hash rather than that cookie value.
- Only explicitly assigned moderators can access `/moderation` and its API. Patient privacy
  and private-material reports appear first. Each report retains its published revision and
  original comment text; evidence excludes private source uploads and account identities.
- Moderators can dismiss a report, remove a comment, or take down a quiz. A note is required
  for every action and appears in a private audit trail. Takedowns withdraw public access,
  revoke public runs, and hold republishing until a moderator releases the hold.
- Releasing a hold does not publish a quiz automatically. Its creator must review and publish
  again. Moderator membership is managed through the private database, never self-service.

### Public leaderboards

- Show high scores on every public quiz detail page. Rank only completed whole-quiz runs in
  the same ranking revision. Keep separate timed and untimed rankings. Sort by the highest
  total points and share ranks for tied scores. Use a stable display order within ties.
- A player can opt in after completing a run. Use a user-approved public display name and show
  one best shared run per signed-in player per board. Let players withdraw a shared score.
  Guests can read boards and play without publishing rankings.
- Calculate totals from a single server-recorded run across its wards. Apply the existing
  timing and accuracy rules for the chosen mode and use server-verified totals. Public reads
  expose the display name, score, and rank. Keep account emails, responses, and private
  attempt history inside owner-authorized views.
- Publishing changes to questions, playable order, answer keys, or scoring starts a new
  ranking revision. The current board starts fresh. Title, description, tags, and feedback-only
  edits retain the board when the scored play contract is identical. Historical results stay
  in each player's private history.

### Dropdown cloze and partial-credit feedback

- Show numbered blanks with controls inline on desktop. On narrow screens, keep the numbered
  sentence blanks visible and render matching full-width controls below. Give each control a
  label that describes its blank and position. Highlight the next unanswered blank, preserve
  choice order on resume, and indicate when required blanks are incomplete.
- Support keyboard navigation and screen-reader labels for the controls, with no required
  drag interaction. After submission, show the selected and correct answer next to each blank.
- Show accuracy and speed points separately. For cloze and bow tie, show the submitted and
  correct choices and the credit earned per blank or group. For select-all, show correct
  selections, incorrect selections, missed choices, the deduction, and the denominator.
  Use the score and scoring version saved for the attempt. Show the same explanation in ward
  feedback and results where available, including any zero-credit deduction.
- Preserve existing grades and scoring. For example, two valid selections and one distractor
  against three correct keys earn one third of the item under the current partial-credit rule.
  Partial answers earn zero speed points.

### Game audio

- Start the music loop from the **Start ward** gesture. Include sound effects for selecting
  an answer, correct feedback, incorrect feedback, and partial credit. Use a separately
  adjustable ticking cue during active timed play and stop it when the timer pauses, an
  answer is submitted, or the player leaves the ward.
- Use a persistent labeled mute button during gameplay. Remember the device preference and
  let a player turn ticking off independently. Match each sound with a visual status, keep
  volume low by default, and continue play if audio fails or the browser blocks playback.
- Prototype Howler.js on desktop Chrome, mobile Safari, and Android Chrome. Load audio when
  entering gameplay and clean up playback on exit. Bundle a small licensed or original loop
  and effects. Generation may happen once during asset production. Record source, license,
  attribution, and redistribution rights for each asset.
  [Howler.js documentation](https://github.com/goldfire/howler.js)

### Footer and Trust Center

- Add a consistent responsive footer with Privacy Policy, Terms and Conditions, Cookies,
  Contact Us, Trust Center, Acceptable Use, Inclusion & Accessibility, and a current-year
  copyright notice using the approved owner name.
- Use the Trust Center as a hub for policies, accessibility information, data practices,
  and reporting. Provide a designated support inbox on Contact Us. Use Ward Rounds–specific
  copy covering the actual use of account data, course materials, Gemini processing, public
  contributions, scores, cookies and device storage, reporting, and privacy choices.
- Validate policy facts against the released product. Get owner approval for the policy copy
  and confirm the support and reporting contacts before launch. The Trust Center information
  architecture can draw on Kahoot's organization. [Kahoot Trust Center](https://trust.kahoot.com/)

## Testing Decisions

- Use the existing Playwright and Supabase integration paths. The primary acceptance test
  uses an owner, a second signed-in account, and a guest. The owner edits and publishes a quiz.
  The guest finds it, checks high scores, and plays. The second account likes, comments,
  completes a run, and opts in to share a score. The owner makes the quiz private. Verify
  revoked public reads, ended active runs, and retained private score history.
- Assert public response fields directly. Test that quiz details, search, leaderboard,
  metadata, and play results expose no private source identifiers, links, excerpts, account
  emails, or keys before submission. Test owner, visitor, and moderator permissions on the
  same paths, including concurrent publish and unpublish requests.
- Test draft isolation, edits to every supported format, stale saves, attempts pinned to
  revisions, metadata-only publishing, and fresh leaderboards when scoring content changes.
- Test the popularity windows on both boundaries, duplicate completions, anonymous runs,
  likes, ties, pagination, and private or removed content. Test public score opt-in,
  withdrawal, equal scores, replacement by a better run, and separation of timing modes.
- Exercise phone, tablet, and desktop layouts. Complete cloze questions with the keyboard
  and check focus, overflow, and partial-credit explanations. Verify contrast and focus
  during transitions and check the new flows in a manual screen-reader session separately
  from automated accessibility checks.
- Verify audio start, mute persistence, independent ticking, selected and graded cues,
  pause, replay, tab navigation, and audio-load failure. Check actual playback on at least
  one phone and one desktop browser and verify that muted and silent gameplay remains usable.
- Check every footer link, policy title, contact destination, and copyright year. Confirm
  the legal and privacy pages match the approved product configuration before publishing.

## Out of Scope

- Live multiplayer, direct messaging, nested replies, follows, and staff-curated Featured
  placements.
- Copying Kahoot's interface, policy text, or audio assets.
- Public sharing of source uploads or private citation artifacts.
- AI grading and generating music on demand during play.

## Further Notes

- Deliver owner detail and revisions first, then publication and public play with moderation.
  Add leaderboards, Discovery search, and popularity once public completions are available.
  Palette, cloze feedback, audio, and policy pages can be verified independently.
- The recommended hex values, initial search controls, and same-window like tiebreaker give
  the implementation concrete defaults. Verify the palette on real screens before locking it.
- Release inputs include an approved copyright owner name, monitored support and reporting
  contacts, approved policy copy, and audio licenses. The application can be built and
  tested with fixtures while those inputs are being finalized.
