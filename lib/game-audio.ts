import { Howl, Howler } from 'howler';
import { z } from 'zod';

/** Device-only audio settings; these never affect grading or saved attempts. */
export const audioPreferencesSchema = z.object({
  muted: z.boolean(),
  ticking: z.boolean(),
  volume: z.number().min(0).max(100),
});

export type TAudioPreferences = z.infer<typeof audioPreferencesSchema>;
export type TAudioCue = 'selection' | 'correct' | 'incorrect' | 'partial';

/** Own one gameplay audio session without changing Howler's global mute or volume. */
export function createGameAudio(onUnavailable: () => void) {
  let isUnavailable = false;
  let preferences: TAudioPreferences = { muted: false, ticking: false, volume: 25 };
  let isActive = false;
  let isPaused = false;
  let shouldTick = false;
  const sounds: Howl[] = [];
  let musicId: number | null = null;
  let tickId: number | null = null;

  function stop() {
    sounds.forEach((sound) => sound.stop());
  }

  function fail() {
    if (isUnavailable) return;
    isUnavailable = true;
    stop();
    onUnavailable();
  }

  const music = new Howl({
    src: ['/audio/first-shift.wav'],
    onload: synchronize,
    loop: true,
    volume: 0.1,
    onloaderror: fail,
    onplayerror: fail,
  });
  const tick = new Howl({
    src: ['/audio/tick.wav'],
    onload: synchronize,
    loop: true,
    volume: 0.05,
    onloaderror: fail,
    onplayerror: fail,
  });
  const effects = new Howl({
    src: ['/audio/feedback.wav'],
    volume: 0.2,
    sprite: {
      selection: [0, 120],
      correct: [300, 500],
      incorrect: [1000, 350],
      partial: [1600, 500],
    },
    onloaderror: fail,
    onplayerror: fail,
  });
  sounds.push(music, tick, effects);

  function synchronize() {
    if (isUnavailable) return;
    const canPlay = isActive && !isPaused && !preferences.muted && preferences.volume > 0;
    music.volume((preferences.volume / 100) * 0.4);
    effects.volume((preferences.volume / 100) * 0.8);
    tick.volume((preferences.volume / 100) * 0.2);
    if (canPlay && music.state() === 'loaded') {
      if (musicId === null) musicId = music.play();
      else if (!music.playing(musicId)) music.play(musicId);
    } else if (!isActive && musicId !== null) {
      music.stop(musicId);
      musicId = null;
    } else if (!canPlay && musicId !== null) music.pause(musicId);
    if (canPlay && shouldTick && preferences.ticking && tick.state() === 'loaded') {
      if (tickId === null) tickId = tick.play();
      else if (!tick.playing(tickId)) tick.play(tickId);
    } else if (tickId !== null) {
      tick.stop(tickId);
      tickId = null;
    }
    if (!canPlay) effects.stop();
  }

  return {
    unlock() {
      if (Howler.noAudio) fail();
      else if (Howler.ctx?.state === 'suspended') void Howler.ctx.resume().catch(fail);
    },
    configure(next: TAudioPreferences) {
      preferences = next;
      synchronize();
    },
    run(active: boolean, paused: boolean) {
      isActive = active;
      isPaused = paused;
      synchronize();
    },
    ticking(enabled: boolean) {
      shouldTick = enabled;
      synchronize();
    },
    cue(cue: TAudioCue) {
      if (!isUnavailable && isActive && !isPaused && !preferences.muted && preferences.volume > 0) {
        effects.stop();
        effects.play(cue);
      }
    },
    dispose() {
      sounds.forEach((sound) => sound.unload());
    },
  };
}
