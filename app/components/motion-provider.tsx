'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { motionModeSchema, motionStorageKey, type TMotionMode } from '@/lib/motion';

interface IMotionContext {
  mode: TMotionMode;
  isReady: boolean;
  isAutomatic: boolean;
  onChange: (mode: TMotionMode | null) => void;
}

const MotionContext = createContext<IMotionContext | null>(null);

/** Read the shared presentation preference without changing gameplay or audio state. */
export function useMotion() {
  const context = useContext(MotionContext);
  if (!context) throw new Error('Motion controls require the site motion provider.');
  return context;
}

/** Start motion-free, then resolve the device default or a validated explicit preference. */
export function MotionProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<TMotionMode | null>(null);
  const [isReduced, setReduced] = useState(true);
  const [isReady, setReady] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleMedia = () => setReduced(media.matches);
    const handleStorage = (event?: StorageEvent) => {
      if (event && event.key !== motionStorageKey && event.key !== null) return;
      try {
        const value = event ? event.newValue : localStorage.getItem(motionStorageKey);
        const result = motionModeSchema.safeParse(value);
        setChoice(result.success ? result.data : null);
      } catch {
        /* Preserve the in-memory choice when device storage cannot be read. */
      }
    };
    handleMedia();
    handleStorage();
    setReady(true);
    media.addEventListener('change', handleMedia);
    window.addEventListener('storage', handleStorage);
    return () => {
      media.removeEventListener('change', handleMedia);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);
  function handleChange(next: TMotionMode | null) {
    setChoice(next);
    try {
      if (next) localStorage.setItem(motionStorageKey, next);
      else localStorage.removeItem(motionStorageKey);
    } catch {
      /* Keep the explicit preference in memory on restricted devices. */
    }
  }
  const mode = isReady ? (choice ?? (isReduced ? 'reduced' : 'full')) : 'off';
  return (
    <MotionContext.Provider
      value={{ mode, isReady, isAutomatic: choice === null, onChange: handleChange }}
    >
      <div data-motion={mode}>{children}</div>
    </MotionContext.Provider>
  );
}
