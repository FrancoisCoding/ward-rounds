# Solo scoring and future multiplayer

## Problem Statement

Students want a quicker way into saved quiz play and feedback that rewards accurate, fast
answers. They also want to understand how today's solo scoreboard could become room standings
when they study together.

## Solution

Open saved play at `/solo?quizId=…`. Show a heartbeat while the ward loads, then a count-up timer
for each scored question. Score the selected answer IDs directly and save the result after each
question. Show each student's points as they play and compare recent and best attempts at the
end of a ward. Define the room model, game loop, and scoring rules for future multiplayer.

## User Stories

1. As a student, I want a solo link I can reopen on another device, so that I can resume my quiz.
2. As a student, I want my existing saved play links to open the same quiz and attempt.
3. As a student, I want clear loading feedback, so that I know my saved ward is opening.
4. As a student who prefers reduced motion, I want a static heartbeat loading screen.
5. As a student, I want the question timer to count up and stop when my answer is saved.
6. As a student, I want faster correct answers to earn more points on the scoreboard.
7. As a student, I want missed answers to show a rationale and citation without a speed award.
8. As a student, I want a way to answer after the speed bonus runs out.
9. As a student, I want separate accuracy and speed totals so I understand my score.
10. As a student, I want to see my best and recent attempts for this ward.
11. As a student, I want my existing accuracy history to remain available.
12. As a student, I want short-response practice with a rubric I can use to check my own work.
13. As a future host, I want a private room and join code so I can invite my study group.
14. As a future player, I want to rejoin my room and keep my submitted answers and points.
15. As a future player, I want standings after each question and a final podium.
16. As a future host, I want control over sharing teaching material with the room.

## Implementation Decisions

- The quiz revision owns difficulty. Use `quizId` and optional `attempt` query parameters.
  Existing play URLs redirect to solo and carry the saved attempt ID.
- Show a static pulse line with reduced motion. Render loading feedback during real navigation,
  quiz reads, and attempt reads. Display the loaded ward when it is ready.
- A complete, exact selection earns 100 accuracy points. Incorrect selections earn zero.
  Correct answers also earn a whole-number speed bonus that falls linearly from 100 to zero
  over 30 seconds for multiple choice and 45 seconds for select-all. There is no deadline.
- Persist a server-managed start time for each scored question and the elapsed time at
  submission. Reloads and device switches keep the same clock. Duplicate submissions retain
  the first saved answer and points.
- Keep instructor order and preserve saved attempts. Short responses use unscored self-review
  with the source-backed rubric, rationale, tip, and citations. Gemini generates quizzes.
- Each ward has two to five questions. Group neighboring topics as needed to avoid one-question
  wards. If regrouping changes which questions make up a ward, earlier attempts and their own
  scoreboards remain available under **Previous attempts**.
- Ward unlock uses at least 80% accuracy across scored questions. Complete a review-only ward
  to continue to the next ward. Show review-only completion without an accuracy percentage.
- The solo scoreboard shows accuracy, speed, total points, personal best, and recent attempts
  for the same quiz revision and ward. Older attempts appear in accuracy history.

### Future multiplayer

- Use a separate `/multi` entry for joining a room or hosting a quiz. Keep the quiz revision and
  scoring rules fixed for the room. Start with synchronous, host-paced rooms.
- Room lifecycle runs from lobby to question, answer reveal, standings, and final podium.
  The host advances the room. Each player sees the prompt and choices on their device.
- Require a signed-in pilot account and a private room join code. Use an opaque room ID behind
  the code. Enforce room membership and host permissions server-side.
- Store rooms, memberships, rounds, and one accepted submission per player and question.
  Use a server clock shared within the room. Keep standings read-only and derived from saved
  answers. Rejoining restores the current stage and the player's own accepted submission.
- Use the same deterministic scoring function for each correct selection. Rank players
  by total points and share ranks for equal totals. Reveal rationales after the question
  closes. Leave short responses available for unscored review.
- Share only the selected game revision and generated feedback with participants. The host
  chooses whether to share original course materials separately. Enforce that choice at
  source access. Quiz ownership and private study history remain account-scoped.
- Use realtime events to signal committed room changes. On reconnect, retrieve the authorized
  current room snapshot. Plan host disconnect and room expiry behavior before launch.

## Testing Decisions

- Use browser tests at the existing student-facing boundary for legacy redirects, loading and
  reduced motion, play, timer resume, feedback, and the scoreboard on phone and desktop.
- Use the existing database and authenticated API boundary for exact selections, point
  calculation, zero-bonus answers, duplicate submissions, timestamp persistence, account
  isolation, older history, and accuracy-only ward unlock.
- Multiplayer acceptance will cover room isolation, joining and rejoining, submitted-answer
  locking, tamper-resistant timing, host permissions, equal ranks, and private source access.

## Out of Scope

- The current implementation excludes room hosting, realtime events, and multi-student play.
- Global leaderboards, public rooms, and multiplayer grade exports are future product decisions.

## Further Notes

The solo scoreboard and future room standings share a scoring rule. Solo accuracy gates ward
progress. Multiplayer uses points for standings.
