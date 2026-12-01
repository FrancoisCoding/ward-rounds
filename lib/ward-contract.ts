import { z } from 'zod';
import { difficulties, quizQuestionSchema } from './quiz-contract';

export const WARD_PASS_SCORE = 80;
export const MAX_WARD_QUESTIONS = 5;
export const MIN_WARD_QUESTIONS = 2;

const wardSummarySchema = z.object({
  index: z.number(),
  title: z.string(),
  questionCount: z.number(),
  scoredQuestionCount: z.number(),
  isUnlocked: z.boolean(),
  hasFinished: z.boolean(),
  bestScore: z.number().nullable(),
  activeAttemptId: z.string().nullable(),
});
export type IWardSummary = z.infer<typeof wardSummarySchema>;

export const wardMapSchema = z.object({
  title: z.string(),
  difficulty: z.enum(difficulties),
  wards: z.array(wardSummarySchema),
  hasMisses: z.boolean().optional(),
  previousAttempts: z.array(z.object({
    id: z.string(),
    title: z.string(),
    isComplete: z.boolean(),
  })),
});
export type IWardMap = z.infer<typeof wardMapSchema>;

export const wardScoreboardSchema = z.object({
  bestPoints: z.number().nullable(),
  hasOlderAttempts: z.boolean(),
  recentAttempts: z.array(z.object({
    id: z.string(),
    accuracy: z.number().nullable(),
    points: z.number().nullable(),
    completedAt: z.string(),
  })),
});
export type IWardScoreboard = z.infer<typeof wardScoreboardSchema>;

const gradedRubricSchema = z.array(z.object({
  criterion: z.string(),
  weight: z.number(),
  earned: z.number(),
  explanation: z.string(),
}));
const savedAnswerSchema = z.object({
  questionId: z.string(),
  choiceIds: z.array(z.string()),
  response: z.string(),
  score: z.number(),
  speedPoints: z.number().optional(),
  elapsedMs: z.number().nullable().optional(),
  isReview: z.boolean().optional(),
  rubric: gradedRubricSchema.optional(),
});
export type ISavedAnswer = z.infer<typeof savedAnswerSchema>;

const attemptQuestionSchema = quizQuestionSchema.pick({
  id: true, prompt: true, format: true, topic: true, choices: true,
});
export type TAttemptQuestion = z.infer<typeof attemptQuestionSchema>;

export const attemptViewSchema = z.object({
  id: z.string(),
  quizId: z.string(),
  wardIndex: z.number(),
  isPreviousLayout: z.boolean(),
  title: z.string(),
  cursor: z.number(),
  questionCount: z.number(),
  scoredQuestionCount: z.number(),
  isPaused: z.boolean().optional(),
  questionStartedAt: z.string().nullable(),
  questionElapsedMs: z.number().nullable(),
  completedAt: z.string().nullable(),
  score: z.number().nullable(),
  accuracyPoints: z.number(),
  speedPoints: z.number(),
  totalPoints: z.number().nullable(),
  usesSpeedPoints: z.boolean(),
  question: attemptQuestionSchema,
  feedback: savedAnswerSchema.extend({
    ...quizQuestionSchema.pick({
      correctChoiceIds: true, rationale: true, tip: true, citations: true, rubric: true,
    }).shape,
    previousGrade: gradedRubricSchema.optional(),
  }).nullable(),
});

export type IAttemptView = z.infer<typeof attemptViewSchema>;

const questionId = z.string().min(1).max(100);
export const attemptActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('advance'), questionId }),
  z.object({ action: z.literal('pause'), questionId }),
  z.object({ action: z.literal('resume'), questionId }),
  z.object({
    action: z.literal('answer'),
    questionId,
    choiceIds: z.array(z.string().min(1).max(100)).max(7),
    response: z.string().trim().max(600),
  }),
]);
export type TAttemptAction = z.infer<typeof attemptActionSchema>;
