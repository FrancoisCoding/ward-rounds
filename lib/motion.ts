import { z } from 'zod';

/** Device-local presentation intensity, independent of quiz difficulty and audio. */
export const motionModeSchema = z.enum(['full', 'reduced', 'off']);
export type TMotionMode = z.infer<typeof motionModeSchema>;
export const motionStorageKey = 'ward-rounds-motion-v1';
