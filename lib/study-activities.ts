import { z } from 'zod';
import { difficulties, quizQuestionSchema, validAnswerKey } from './quiz-contract';

export const activityKindHeader = 'X-Ward-Activity-Kind';
export const activityStatusHeader = 'X-Ward-Activity-Status';
export const activityKinds = ['scenario', 'vocabulary'] as const;
export const cardKinds = ['basic', 'reverse', 'cloze'] as const;
export const referenceSchema = z.object({
  sourceId: z.uuid(),
  sourceTitle: z.string(),
  position: z.number().int().positive(),
  label: z.string(),
  evidence: z.string().min(3).max(500),
});
export const noteSchema = z.object({
  id: z.uuid(),
  term: z.string().trim().min(1).max(180),
  definition: z.string().trim().min(1).max(1600),
  context: z.string().max(1600),
  cloze: z.string().max(1600),
  tags: z.array(z.string().max(80)).max(10),
  references: z.array(referenceSchema).min(1).max(4),
});
export const scenarioSchema = z
  .object({
    id: z.uuid(),
    title: z.string().min(1).max(180),
    assessment: z.string().min(1).max(4000),
    notes: z.string().max(4000),
    diagnosisKind: z.enum(['medical_condition', 'nursing_diagnosis']),
    questions: z.array(quizQuestionSchema).length(3),
  })
  .refine((value) => value.questions.every(validAnswerKey), 'Invalid scenario answer key.');
export const activityPayloadSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('scenario'),
    cases: z.array(scenarioSchema).max(26),
    coverage: z.array(z.string()),
  }),
  z.object({
    kind: z.literal('vocabulary'),
    notes: z.array(noteSchema).max(200),
    coverage: z.array(z.string()),
  }),
]);
export type TActivityPayload = z.infer<typeof activityPayloadSchema>;
export type TScenario = z.infer<typeof scenarioSchema>;
export type TVocabularyNote = z.infer<typeof noteSchema>;
export const activityInputSchema = z
  .object({
    fromActivityId: z.uuid().optional(),
    requestId: z.uuid(),
    kind: z.enum(activityKinds),
    difficulty: z.enum(difficulties),
    variants: z.array(z.enum(cardKinds)).min(1).max(3),
    excludeTerms: z.array(z.string().max(180)).max(200).default([]),
  })
  .strict();
export const activityRowSchema = z.object({
  id: z.uuid(),
  study_set_id: z.uuid(),
  kind: z.enum(activityKinds),
  title: z.string(),
  description: z.string(),
  status: z.enum(['queued', 'processing', 'completed', 'failed', 'cancelled']),
  error_message: z.string().nullable(),
  created_at: z.string(),
  revision: z.number().int(),
});
export type TActivityRow = z.infer<typeof activityRowSchema>;
export const preferencesSchema = z.object({
  timezone: z
    .string()
    .max(100)
    .refine((value) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }, 'Choose a valid study timezone.'),
  newLimit: z.number().int().min(0).max(100),
});
export const ratingSchema = z.enum(['again', 'hard', 'good', 'easy']);
export const activityActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.enum(['cancel', 'retry', 'delete']) }),
  z.object({
    action: z.literal('metadata'),
    title: z.string().trim().min(1).max(180),
    description: z.string().max(2000),
    revision: z.number().int().nonnegative(),
  }),
  z.object({ action: z.literal('preferences'), ...preferencesSchema.shape }),
  z.object({
    action: z.literal('start'),
    caseId: z.uuid(),
    timed: z.boolean(),
    requestId: z.uuid(),
  }),
  z.object({
    action: z.literal('answer'),
    attemptId: z.uuid(),
    position: z.number().int().min(0).max(2),
    choices: z.array(z.string()).min(1).max(20),
  }),
  z.object({ action: z.enum(['pause', 'resume', 'attempt']), attemptId: z.uuid() }),
  z.object({ action: z.literal('reveal'), cardId: z.uuid(), revision: z.number().int() }),
  z.object({
    action: z.literal('rate'),
    cardId: z.uuid(),
    token: z.uuid(),
    requestId: z.uuid(),
    rating: ratingSchema,
  }),
  z.object({ action: z.literal('note'), note: noteSchema, revision: z.number().int() }),
  z.object({ action: z.literal('delete_note'), noteId: z.uuid(), revision: z.number().int() }),
  z.object({ action: z.literal('suspend'), cardId: z.uuid(), isSuspended: z.boolean() }),
]);
export type TActivityAction = z.infer<typeof activityActionSchema>;

/** Build recall prompts once per grounded concept; skip unsupported cloze variants. */
export function noteCards(note: TVocabularyNote, variants: (typeof cardKinds)[number][]) {
  return variants.flatMap((kind) => {
    if (
      kind === 'cloze' &&
      (!note.cloze.includes('{{answer}}') || note.cloze.split('{{answer}}').length !== 2)
    )
      return [];
    return [
      {
        kind,
        front:
          kind === 'basic'
            ? note.term
            : kind === 'reverse'
              ? note.definition
              : note.cloze.replace('{{answer}}', '[…]'),
        back:
          kind === 'basic'
            ? note.definition
            : kind === 'reverse'
              ? note.term
              : note.term + '\n' + note.definition,
      },
    ];
  });
}

/** Distinguish meanings of the same abbreviation using its course context. */
export function vocabularyConceptKey(note: Pick<TVocabularyNote, 'term' | 'context'>) {
  return (note.term + ' :: ' + note.context.slice(0, 120))
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
