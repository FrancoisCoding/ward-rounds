'use client';

import NumberFlow, { type Format as TNumberFormat } from '@number-flow/react';
import { useMotion } from './motion-provider';

interface IStudyNumberProps {
  value: number;
  suffix?: string;
  prefix?: string;
  format?: TNumberFormat;
}

/** Animate authoritative value changes only while the shared motion mode allows it. */
export function StudyNumber({ value, suffix, prefix, format }: IStudyNumberProps) {
  const { mode, isReady } = useMotion();
  return (
    <span className="inline-block min-w-[1ch] whitespace-nowrap tabular-nums">
      <NumberFlow
        aria-hidden="true"
        value={value}
        suffix={suffix}
        prefix={prefix}
        locales="en-US"
        format={format}
        animated={isReady && mode === 'full'}
        respectMotionPreference={false}
        transformTiming={{ duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' }}
        spinTiming={{ duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' }}
      />
      <span className="sr-only">
        {prefix}
        {new Intl.NumberFormat('en-US', format).format(value)}
        {suffix}
      </span>
    </span>
  );
}
