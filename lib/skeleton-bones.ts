import { z } from 'zod';

export const captureLayouts = [
  'study-overview',
  'discovery-featured',
  'discovery-search',
  'discovery-featured-guest',
  'discovery-search-guest',
  'materials',
  'source-review',
  'owner-quiz',
  'quiz-publication',
  'study-plan',
  'progress-history',
  'progress-results',
  'progress-charts',
  'quiz-library',
  'quiz-history',
  'vocabulary-library',
  'activity-cards',
  'vocabulary-review',
] as const;
export type TCaptureLayout = (typeof captureLayouts)[number];

export const captureWidths = [320, 390, 412, 640, 768, 1024, 1280, 1440] as const;

const boneSchema = z
  .tuple([
    z.number().finite(),
    z.number().finite(),
    z.number().nonnegative().finite(),
    z.number().nonnegative().finite(),
    z.union([z.number().nonnegative(), z.literal('50%')]),
  ])
  .rest(z.boolean());
const layoutSchema = z
  .object({
    name: z.string(),
    viewportWidth: z.number().positive(),
    width: z.number().positive(),
    height: z.number().positive(),
    bones: z.array(boneSchema).min(1).max(1000),
  })
  .strict();
export const boneArtifactSchema = z
  .object({
    _hash: z
      .string()
      .regex(/^[a-f0-9]{32}$/)
      .optional(),
    breakpoints: z.record(z.string().regex(/^\d+$/), layoutSchema),
  })
  .strict()
  .refine((artifact) => captureWidths.every((width) => artifact.breakpoints[String(width)]), {
    message: 'Missing responsive skeleton frame.',
  });

export type TBoneLayouts = z.infer<typeof boneArtifactSchema>['breakpoints'];
