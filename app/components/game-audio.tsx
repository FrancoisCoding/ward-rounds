'use client';

import { Volume2, VolumeX } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  audioPreferencesSchema,
  createGameAudio,
  type TAudioCue,
  type TAudioPreferences,
} from '@/lib/game-audio';
import { Button } from './ui/button';
import { MotionControls } from './motion-controls';
import HeartbeatLoading from './heartbeat-loading';
import { useQuizFocusState } from './quiz-focus';

interface IGameAudioContext {
  begin: () => void;
  cue: (cue: TAudioCue) => void;
  run: (active: boolean, paused: boolean) => void;
  ticking: (enabled: boolean) => void;
}

const AudioContext = createContext<IGameAudioContext | null>(null);
const storageKey = 'ward-rounds-audio-v1';
const defaults: TAudioPreferences = { muted: false, ticking: false, volume: 25 };

/** Access optional game audio; study activities outside a ward remain silent. */
export function useGameAudio() {
  return useContext(AudioContext);
}

/** Keep music tied to the run rather than question mounts or pending answer requests. */
export function useGameRun(isActive: boolean, isPaused = false) {
  const run = useGameAudio()?.run;
  useEffect(() => {
    run?.(isActive, isPaused);
  }, [run, isActive, isPaused]);
  useEffect(() => () => run?.(false, false), [run]);
}

/** Scope sound, device preferences, and accessible controls to a gameplay surface. */
export function GameAudioProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState(defaults);
  const isFocused = useQuizFocusState();
  const [isOptionsOpen, setOptionsOpen] = useState(false);
  const [isReady, setReady] = useState(false);
  const [isUnavailable, setUnavailable] = useState(false);
  const preferencesRef = useRef(defaults);
  const engine = useRef<ReturnType<typeof createGameAudio> | null>(null);
  const activity = useRef({ active: false, paused: false, ticking: false });
  const hasStartedRef = useRef(false);

  useEffect(() => {
    try {
      const value = localStorage.getItem(storageKey);
      const saved = value ? audioPreferencesSchema.safeParse(JSON.parse(value)) : null;
      if (saved?.success) {
        preferencesRef.current = saved.data;
        setPreferences(saved.data);
      }
    } catch {
      /* Restricted device storage keeps the in-memory preferences. */
    }
    setReady(true);
    return () => {
      engine.current?.dispose();
      engine.current = null;
    };
  }, []);

  const begin = useCallback(() => {
    hasStartedRef.current = true;
    if (preferencesRef.current.muted) return;
    try {
      if (!engine.current) engine.current = createGameAudio(() => setUnavailable(true));
      engine.current.unlock();
      engine.current.configure(preferencesRef.current);
      engine.current.run(activity.current.active, activity.current.paused);
      engine.current.ticking(activity.current.ticking);
    } catch {
      setUnavailable(true);
    }
  }, []);

  const setRun = useCallback((active: boolean, paused: boolean) => {
    activity.current = { ...activity.current, active, paused };
    engine.current?.run(active, paused);
  }, []);
  const setTicking = useCallback((enabled: boolean) => {
    activity.current.ticking = enabled;
    engine.current?.ticking(enabled);
  }, []);
  const cue = useCallback((value: TAudioCue) => engine.current?.cue(value), []);
  const context = useMemo(
    () => ({ begin, cue, run: setRun, ticking: setTicking }),
    [begin, cue, setRun, setTicking],
  );

  function handlePreferences(next: TAudioPreferences) {
    preferencesRef.current = next;
    setPreferences(next);
    engine.current?.configure(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* Play without storage. */
    }
    if (!next.muted && hasStartedRef.current && !engine.current) begin();
  }

  function handleRetry() {
    engine.current?.dispose();
    engine.current = null;
    setUnavailable(false);
    begin();
  }

  if (!isReady) return <HeartbeatLoading />;

  return (
    <AudioContext.Provider value={context}>
      <section aria-label="Game audio" className="mb-6 rounded-[0.875rem] border-2 border-line-soft bg-rail px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            aria-pressed={preferences.muted}
            onClick={() => {
              const next = { ...preferences, muted: !preferences.muted };
              handlePreferences(next);
              if (!next.muted) begin();
            }}
          >
            {preferences.muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
            <span className={isFocused ? 'sr-only' : undefined}>
              {preferences.muted ? 'Unmute game audio' : 'Mute game audio'}
            </span>
          </Button>
          <details
            className="game-audio-options"
            data-focused={isFocused}
            open={!isFocused || isOptionsOpen}
            onToggle={(event) => {
              if (isFocused) setOptionsOpen(event.currentTarget.open);
            }}
          >
            <summary className="min-h-11 cursor-pointer py-3 text-sm">Sound options</summary>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={preferences.ticking}
                  onChange={(event) =>
                    handlePreferences({ ...preferences, ticking: event.target.checked })
                  }
                />
                Timer ticking
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                Volume
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={preferences.volume}
                  aria-label="Volume"
                  aria-valuetext={preferences.volume + ' percent'}
                  className="min-h-11 w-24 accent-primary"
                  onChange={(event) =>
                    handlePreferences({ ...preferences, volume: Number(event.target.value) })
                  }
                />
                <span className="w-8 tabular-nums">{preferences.volume}%</span>
              </label>
            </div>
          </details>
          {!isFocused && <MotionControls />}
        </div>
        {isUnavailable ? (
          <p role="status" className="mb-0 text-sm text-muted-foreground">
            Sound is unavailable. You can keep playing silently.{' '}
            <Button type="button" variant="link" className="min-h-11" onClick={handleRetry}>
              Retry sound
            </Button>
          </p>
        ) : !isFocused ? (
          <p className="mb-0 text-xs text-muted-foreground">
            Quiet music and feedback begin when you start or answer. Ticking is optional.
          </p>
        ) : null}
      </section>
      {children}
    </AudioContext.Provider>
  );
}
