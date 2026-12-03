import { z } from 'zod';
import {
  activityRowSchema,
  noteSchema,
  preferencesSchema,
  referenceSchema,
  cardKinds,
} from './study-activities';
import { quizQuestionSchema } from './quiz-contract';
import { answerBreakdownSchema, attemptQuestionSchema } from './ward-contract';

export const scenarioViewSchema = z.object({
  id: z.uuid(),
  caseId: z.uuid(),
  title: z.string(),
  assessment: z.string(),
  notes: z.string(),
  diagnosisKind: z.enum(['medical_condition', 'nursing_diagnosis']),
  cursor: z.number(),
  timed: z.boolean(),
  isPaused: z.boolean(),
  elapsedMs: z.number(),
  completed: z.boolean(),
  savedChoices: z.array(z.array(z.string())),
  updates: z.array(z.string()),
  question: attemptQuestionSchema.nullable(),
  review: z
    .array(
      z.object({
        question: quizQuestionSchema,
        choices: z.array(z.string()),
        accuracyPoints: z.number(),
        speedPoints: z.number(),
        elapsedMs: z.number().nullable(),
        stage: z.string(),
        breakdown: answerBreakdownSchema.optional(),
      }),
    )
    .nullable(),
});
export type TScenarioView = z.infer<typeof scenarioViewSchema>;
export const vocabularyQueueSchema = z.object({
  due: z.number(),
  upcoming: z.number(),
  new: z.number(),
  nextDue: z.string().nullable(),
  events: z.number(),
  cards: z.number(),
  remaining: z.number(),
  day: z.string(),
  preferences: preferencesSchema.extend({ isConfigured: z.boolean() }),
  card: z
    .object({
      id: z.uuid(),
      noteId: z.uuid(),
      front: z.string(),
      kind: z.string(),
      revision: z.number(),
    })
    .nullable(),
});
export const revealSchema = z.object({
  token: z.uuid(),
  back: z.string(),
  context: z.string(),
  references: z.array(referenceSchema),
});
export const vocabularyPreviewSchema = revealSchema.omit({ token: true }).extend({ front: z.string() });
export const activityDetailSchema = activityRowSchema.extend({
  coverage: z.array(z.string()),
  variants: z.array(z.enum(cardKinds)),
  cases: z.array(z.object({ id: z.uuid(), title: z.string(), diagnosisKind: z.string() })),
  notes: z.object({ items: z.array(noteSchema), total: z.number(), page: z.number() }),
  cards: z.array(
    z.object({
      id: z.uuid(),
      note_id: z.uuid(),
      kind: z.string(),
      front: z.string(),
      is_suspended: z.boolean(),
    }),
  ),
  queue: vocabularyQueueSchema.nullable(),
  attempts: z.array(
    z.object({
      id: z.uuid(),
      case_id: z.uuid(),
      completed: z.boolean(),
      accuracy: z.number().nullable(),
      started_at: z.string(),
    }),
  ),
});
export type TActivityDetail = z.infer<typeof activityDetailSchema>;
export const activityListSchema = z.object({
  items: z.array(activityRowSchema),
  hasMore: z.boolean(),
});
