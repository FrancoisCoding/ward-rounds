import { z } from 'zod';

export const leaderboardSchema = z.object({
  entries: z.array(z.object({
    displayName: z.string(), rank: z.number().int().positive(), points: z.number().nonnegative(),
  })).max(20),
  hasMore: z.boolean(), sharedName: z.string().nullable(), isSignedIn: z.boolean(),
});
export type TLeaderboard = z.infer<typeof leaderboardSchema>;
export const leaderboardInputSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('share'), runId: z.uuid(),
    displayName: z.string().trim().min(1).max(60).refine(name =>
      !/[@<>\u0000-\u001f\u007f]|:\/\/|www\./i.test(name)) }).strict(),
  z.object({ action: z.literal('withdraw'), timed: z.boolean() }).strict(),
]);
export type TLeaderboardInput = z.infer<typeof leaderboardInputSchema>;
