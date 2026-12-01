import { z } from 'zod';

export const difficulties = ['easy', 'medium', 'hard'] as const;
export const MAX_QUIZ_QUESTIONS = 80;
export type TDifficulty = typeof difficulties[number];

const quizCitationSchema = z.object({
  sourceId: z.string(),
  sourceTitle: z.string(),
  position: z.number(),
  label: z.string(),
  evidence: z.string(),
  evidenceType: z.enum(['quote', 'visual']).optional(),
});
export type IQuizCitation = z.infer<typeof quizCitationSchema>;

export const quizQuestionSchema = z.object({
  id: z.string(),
  prompt: z.string(),
  originalPrompt: z.string().nullable(),
  format: z.enum(['multiple_choice', 'select_all', 'short_response']),
  topic: z.string(),
  skill: z.string(),
  choices: z.array(z.object({ id: z.string(), text: z.string() })),
  correctChoiceIds: z.array(z.string()),
  rubric: z.array(z.object({ criterion: z.string(), weight: z.number() })),
  rationale: z.string(),
  tip: z.string(),
  citations: z.array(quizCitationSchema),
});
export type IQuizQuestion = z.infer<typeof quizQuestionSchema>;

export interface IAdaptiveQuizContext {
  focus: string[];
  previousPrompts: string[];
  sourceSections: { sourceId: string; position: number }[];
}

export const generatedQuizSchema = z.object({
  title: z.string(),
  model: z.string(),
  questions: z.array(quizQuestionSchema),
  objectives: z.array(z.object({
    title: z.string(),
    status: z.enum(['covered', 'gap']),
    detail: z.string(),
    questionIds: z.array(z.string()),
  })),
  sourceIssues: z.array(z.object({ citation: quizCitationSchema, detail: z.string() })),
  supplemental: z.array(z.object({
    title: z.string(),
    detail: z.string(),
    citations: z.array(quizCitationSchema),
  })),
  coverageNotes: z.array(z.string()).optional(),
  progressOriginQuizId: z.string().optional(),
});
export type IGeneratedQuiz = z.infer<typeof generatedQuizSchema>;

export const quizJobSchema = z.object({
  id: z.string(),
  difficulty: z.enum(difficulties),
  status: z.enum(['queued', 'processing', 'completed', 'failed', 'cancelled']),
  created_at: z.string(),
  updated_at: z.string(),
  error_message: z.string().nullable(),
});
export type IQuizJob = z.infer<typeof quizJobSchema>;
