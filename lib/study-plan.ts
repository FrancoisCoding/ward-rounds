import { z } from 'zod';

const studyProgressRowSchema = z.object({
  label: z.string(),
  practiced: z.number(),
  correct: z.number(),
  partiallyCorrect: z.number().int().positive().optional(),
});
export type IStudyProgressRow = z.infer<typeof studyProgressRowSchema>;

const studyTaskSchema = z.object({
  title: z.string(),
  description: z.string(),
  quizId: z.string().nullable(),
  activityId: z.string().optional(),
  date: z.string().nullable(),
});
export type IStudyTask = z.infer<typeof studyTaskSchema>;

export const examDateSchema = z.object({ examDate: z.string().nullable() });
export const studyPlanSchema = examDateSchema.extend({
  title: z.string(),
  topics: z.array(studyProgressRowSchema),
  skills: z.array(studyProgressRowSchema),
  tasks: z.array(studyTaskSchema),
});
export type IStudyPlan = z.infer<typeof studyPlanSchema>;
