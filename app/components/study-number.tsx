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
    <NumberFlow
      value={value}
      suffix={suffix}
      prefix={prefix}
      locales="en-US"
      animated={isReady && mode === 'full'}
      respectMotionPreference={false}
      transformTiming={{ duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' }}
      spinTiming={{ duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' }}
    />
  );
}
