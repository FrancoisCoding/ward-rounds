'use client';

import { useId, useRef } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Activity } from 'lucide-react';
import { motionModeSchema } from '@/lib/motion';
import { useMotion } from './motion-provider';
import { Button } from './ui/button';

/** Offer the same accessible device-local motion controls in navigation and gameplay. */
export function MotionControls() {
  const group = useId();
  const container = useRef<HTMLDivElement>(null);
  const { mode, isReady, isAutomatic, onChange } = useMotion();
  return (
    <div ref={container} className="relative" role="group" aria-label="Motion settings">
      <Popover.Root>
        <Popover.Trigger render={<Button variant="ghost" className="min-h-11 gap-2 px-3" />}>
          <Activity aria-hidden="true" className="size-4" />
          Motion:{' '}
          <span className="inline-block w-14 text-left capitalize">
            {isReady ? mode : 'loading'}
          </span>
        </Popover.Trigger>
        <Popover.Portal container={container}>
          <Popover.Positioner
            side="bottom"
            align="end"
            sideOffset={8}
            collisionPadding={16}
            positionMethod="fixed"
            className="z-50"
          >
            <Popover.Popup
              aria-label="Motion intensity"
              className="w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-border
          bg-card p-4 text-foreground shadow-lg"
            >
              <fieldset>
                <legend className="mb-1 font-semibold">Motion intensity</legend>
                {motionModeSchema.options.map((value) => (
                  <label
                    key={value}
                    className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
                  >
                    <input
                      type="radio"
                      name={group}
                      checked={isReady && mode === value}
                      disabled={!isReady}
                      onChange={() => onChange(value)}
                      className="accent-primary"
                    />
                    {value === 'off'
                      ? 'Motion off'
                      : value === 'full'
                        ? 'Full motion'
                        : 'Reduced motion'}
                  </label>
                ))}
              </fieldset>
              <p className="text-xs text-muted-foreground">
                {isAutomatic ? 'Following your device preference.' : 'Saved on this device.'} Sound
                is separate.
              </p>
              <Button variant="outline" className="min-h-11 w-full" onClick={() => onChange(null)}>
                Use device preference
              </Button>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
