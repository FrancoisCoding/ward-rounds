'use client';

import NumberFlow from '@number-flow/react';
import { useMotion } from './motion-provider';

interface IStudyNumberProps {
  value: number;
  suffix?: string;
  prefix?: string;
}

/** Animate authoritative value changes only while the shared motion mode allows it. */
export function StudyNumber({ value, suffix, prefix }: IStudyNumberProps) {
  const { mode, isReady } = useMotion();
  return (
    <span className="inline-block min-w-[1ch] whitespace-nowrap tabular-nums">
      <NumberFlow
        aria-hidden="true"
        value={value}
        suffix={suffix}
        prefix={prefix}
        locales="en-US"
        animated={isReady && mode === 'full'}
        respectMotionPreference={false}
        transformTiming={{ duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' }}
        spinTiming={{ duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' }}
      />
      <span className="sr-only">
        {prefix}
        {new Intl.NumberFormat('en-US').format(value)}
        {suffix}
      </span>
    </span>
  );
}
