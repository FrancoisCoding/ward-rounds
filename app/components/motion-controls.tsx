'use client';

import { useId } from 'react';
import { Activity } from 'lucide-react';
import { motionModeSchema } from '@/lib/motion';
import { useMotion } from './motion-provider';
import { Button } from './ui/button';

/** Offer the same accessible device-local motion controls in navigation and gameplay. */
export function MotionControls() {
  const group = useId();
  const { mode, isReady, isAutomatic, onChange } = useMotion();
  return (
    <details className="relative open:max-sm:w-full" aria-label="Motion settings">
      <summary
        className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md
        px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-primary"
      >
        <Activity aria-hidden="true" className="size-4" />
        Motion: <span className="inline-block w-14 capitalize">{isReady ? mode : 'loading'}</span>
      </summary>
      <div
        className="absolute right-0 z-40 mt-2 w-64 max-w-[85vw] rounded-xl border border-border
        bg-card p-4 text-foreground shadow-lg max-sm:static max-sm:w-full max-sm:max-w-none"
      >
        <fieldset>
          <legend className="mb-1 font-semibold">Motion intensity</legend>
          {motionModeSchema.options.map((value) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input
                type="radio"
                name={group}
                checked={isReady && mode === value}
                disabled={!isReady}
                onChange={() => onChange(value)}
                className="accent-primary"
              />
              {value === 'off' ? 'Motion off' : value === 'full' ? 'Full motion' : 'Reduced motion'}
            </label>
          ))}
        </fieldset>
        <p className="text-xs text-muted-foreground">
          {isAutomatic ? 'Following your device preference.' : 'Saved on this device.'} Sound is
          separate.
        </p>
        <Button variant="outline" className="min-h-11 w-full" onClick={() => onChange(null)}>
          Use device preference
        </Button>
      </div>
    </details>
  );
}
