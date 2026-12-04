# Game audio

Saved wards, public quizzes, and the sample share scoped Howler playback. Starting a ward or
quiz unlocks audio in that user gesture; sample audio begins on the first answer interaction.
Reopening a page stays silent until another gesture. Study activities remain silent.

The labeled mute button, volume slider, and independent ticking checkbox store device-only
preferences in `ward-rounds-audio-v1`. Defaults are 25% volume and ticking off. Restricted or
invalid browser storage falls back to in-memory settings without blocking play. No audio
requests are made before interaction or while starting with mute enabled.

Music belongs to the active run and continues through answer saves, failed-save retries,
feedback, and question changes. Explicit timer pause pauses music at its current position;
resume continues it. Completion and exit stop playback. Mute and zero volume silence it without
changing quiz state. Only one background loop is started, even when several interactions happen
before audio decoding finishes. Ticking has a separate question lifecycle: it only plays for an
active, unanswered timed item and stops during submission, pause, completion, and exit. Selection and correct, partial,
and incorrect feedback cues complement the existing visual feedback. Failed playback leaves
the quiz usable and offers **Retry sound**. Navigating away unloads the session's sounds.

## Original asset provenance

All three files are original procedural sine-wave synthesis produced by
`scripts/generate-game-audio.mjs` for this project. No third-party recordings, compositions,
samples, generative music service, or runtime generation are used. The repository contains the
complete reproduction source. There are no third-party attribution or audio redistribution
restrictions attached to these original project assets. This does not relicense the repository.

| Asset | Purpose | Format | Size |
| --- | --- | --- | --- |
| `public/audio/first-shift.wav` | Original eight-second music loop | Mono, 22,050 Hz, 16-bit PCM | 352,844 bytes |
| `public/audio/feedback.wav` | Selection and three result cues | Mono, 22,050 Hz, 16-bit PCM | 97,064 bytes |
| `public/audio/tick.wav` | Optional one-second ticking loop | Mono, 22,050 Hz, 16-bit PCM | 44,144 bytes |

Recreate the files with `node scripts/generate-game-audio.mjs`. Howler is MIT-licensed; its
license is distributed with the installed package. See the
[Howler documentation](https://github.com/goldfire/howler.js#documentation).

## Verification

Playwright exercises decoded Web Audio scheduling in Chrome at desktop, tablet, and phone
viewports. It verifies distinct result sprites, gesture initiation, mute persistence, volume,
independent ticking, pause/resume position, uninterrupted saves and transitions, failed-save
retry, completion/replay, navigation cleanup, slow decoding without overlapping loops, and
audio-load failure/retry.
Existing sample, saved-ward, and public-play tests retain their keyboard and axe checks.
These checks do not assert physical speaker output or real iOS Safari hardware behavior.
Device listening and Safari hardware verification remain release checks.
