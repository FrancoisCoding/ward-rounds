'use client';

import { useEffect, useRef, useState } from 'react';
import { useMotion } from './motion-provider';

interface IMedicalAccentProps {
  kind?: 'site' | 'entrance' | 'reward' | 'complete';
  isEnabled?: boolean;
}

/** Draw a bounded decorative monitor trace; visibility and user preference govern playback. */
export function MedicalAccent({ kind = 'site', isEnabled = true }: IMedicalAccentProps) {
  const { mode, isReady } = useMotion();
  const surface = useRef<HTMLDivElement>(null);
  const [isVisible, setVisible] = useState(false);
  const [hasPlayed, setPlayed] = useState(false);
  const hasStarted = useRef(false);
  const canPlay = mode === 'full' && isEnabled && isVisible && !hasPlayed;
  useEffect(() => {
    if (isReady && isEnabled && mode !== 'full') setPlayed(true);
    if (canPlay) hasStarted.current = true;
    else if (hasStarted.current) setPlayed(true);
  }, [canPlay, isReady, isEnabled, mode]);
  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={surface}
      aria-hidden="true"
      data-accent={kind}
      data-playing={canPlay}
      onAnimationEnd={(event) => {
        if (event.animationName === 'medical-trace') setPlayed(true);
      }}
      className="medical-accent pointer-events-none relative isolate h-12 w-full overflow-hidden text-primary"
    >
      <svg viewBox="0 0 360 48" fill="none" className="h-full w-full" focusable="false">
        <path
          d="M8 26H112L126 21L139 31L152 8L166 41L180 18L193 26H352"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          pathLength="1"
          className="medical-trace"
        />
        {kind === 'complete' && (
          <circle
            cx="180"
            cy="24"
            r="19"
            stroke="currentColor"
            strokeWidth="1.5"
            className="medical-spark"
          />
        )}
        {(kind === 'reward' || kind === 'complete') &&
          [40, 85, 275, 320].map((x, index) => (
            <circle
              key={x}
              cx={x}
              cy={index % 2 ? 12 : 36}
              r="3"
              fill="currentColor"
              className="medical-spark"
              style={{ animationDelay: index * 50 + 'ms' }}
            />
          ))}
      </svg>
    </div>
  );
}
