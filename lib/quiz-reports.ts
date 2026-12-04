import { z } from 'zod';

export const reportCategories = [
  'patient_privacy', 'private_material', 'incorrect_content', 'harassment', 'copyright', 'other',
] as const;
export const reportLabels: Record<typeof reportCategories[number], string> = {
  patient_privacy: 'Patient-identifying information',
  private_material: 'Private material',
  incorrect_content: 'Incorrect study content',
  harassment: 'Harassment or abusive content',
  copyright: 'Copyright concern',
  other: 'Other',
};
export const quizReportInputSchema = z.object({
  id: z.uuid(), commentId: z.uuid().nullable(),
  category: z.enum(reportCategories), detail: z.string().trim().min(1).max(2000),
}).strict();
export const moderationInputSchema = z.object({
  reportId: z.uuid(),
  action: z.enum(['dismiss', 'remove_comment', 'take_down', 'release_hold']),
  note: z.string().trim().min(1).max(1000),
}).strict();
export const moderationQueueSchema = z.object({
  items: z.array(z.object({
    id: z.uuid(), quiz_title: z.string(), category: z.enum(reportCategories),
    target_kind: z.enum(['quiz', 'comment']), created_at: z.iso.datetime({ offset: true }),
    status: z.enum(['open', 'resolved']), resolution: z.string().nullable(),
    has_hold: z.boolean(), has_quiz: z.boolean(),
  })).max(12),
  hasMore: z.boolean(),
});
export type TModerationQueue = z.infer<typeof moderationQueueSchema>;

const chart = z.object({ title: z.string(), assessment: z.string(), notes: z.string(), update: z.string() });
const evidenceSchema = z.object({
  title: z.string(), description: z.string(),
  questions: z.array(z.object({
    prompt: z.string(), medicationName: z.string().optional(),
    caseChart: chart.nullable(), bowTie: chart.nullable(),
    groups: z.array(z.object({ label: z.string(),
      choices: z.array(z.object({ text: z.string(), isCorrect: z.boolean() })) })),
    rationale: z.string(), tip: z.string(), rubric: z.array(z.string()),
  })),
});
export const moderationReportSchema = z.object({
  id: z.uuid(), title: z.string(), category: z.enum(reportCategories), detail: z.string(),
  targetKind: z.enum(['quiz', 'comment']), commentBody: z.string().nullable(),
  status: z.enum(['open', 'resolved']), resolution: z.string().nullable(),
  hasHold: z.boolean(), hasQuiz: z.boolean(), evidence: evidenceSchema.nullable(),
  events: z.array(z.object({
    action: z.string(), note: z.string(), createdAt: z.iso.datetime({ offset: true }),
  })),
});
export type TModerationReport = z.infer<typeof moderationReportSchema>;
