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

export const generatedFormats = [
  'multiple_choice', 'select_all', 'cloze', 'bow_tie', 'medication',
] as const;

const choiceSchema = z.object({ id: z.string(), text: z.string() });
const responseGroup = z.object({
  id: z.string(),
  label: z.string(),
  choices: z.array(choiceSchema).min(2).max(7),
});
export const clozeSchema = z.array(responseGroup).min(2).max(5);
export const medicationSchema = z.object({
  name: z.string().trim().min(1).max(180),
  category: responseGroup,
  treatment: responseGroup,
});
export const bowTieSchema = z.object({
  assessment: z.string(),
  notes: z.string(),
  condition: responseGroup,
  interventions: responseGroup,
  evaluations: responseGroup,
});
const caseStudySchema = z.object({
  id: z.string(),
  position: z.number().int().min(1).max(3),
  title: z.string(),
  assessment: z.string(),
  notes: z.string(),
  update: z.string().optional(),
  feedbackVersion: z.literal(1).optional(),
  diagnosisKind: z.enum(['medical_condition', 'nursing_diagnosis']).optional(),
});

export const quizQuestionDetailsSchema = z.object({
  id: z.string(),
  prompt: z.string(),
  originalPrompt: z.string().nullable(),
  caseStudy: caseStudySchema.optional(),
  topic: z.string(),
  skill: z.string(),
  choices: z.array(choiceSchema),
  correctChoiceIds: z.array(z.string()),
  rubric: z.array(z.object({ criterion: z.string(), weight: z.number() })),
  rationale: z.string(),
  tip: z.string(),
  citations: z.array(quizCitationSchema),
});
export const quizQuestionSchema = z.discriminatedUnion('format', [
  quizQuestionDetailsSchema.extend({
    format: z.enum(['multiple_choice', 'select_all', 'short_response']),
  }),
  quizQuestionDetailsSchema.extend({ format: z.literal('medication'), medication: medicationSchema }),
  quizQuestionDetailsSchema.extend({ format: z.literal('cloze'), blanks: clozeSchema }),
  quizQuestionDetailsSchema.extend({ format: z.literal('bow_tie'), bowTie: bowTieSchema }),
]);
export type IQuizQuestion = z.infer<typeof quizQuestionSchema>;

export type TGroupedQuestion =
  | Pick<Extract<IQuizQuestion, { format: 'medication' }>, 'format' | 'medication'>
  | Pick<Extract<IQuizQuestion, { format: 'cloze' }>, 'format' | 'blanks'>
  | Pick<Extract<IQuizQuestion, { format: 'bow_tie' }>, 'format' | 'bowTie'>;

/** Return each response group in display order with its required selection count. */
export function responseGroups(question: TGroupedQuestion) {
  if (question.format === 'medication') {
    return [
      { ...question.medication.category, label: 'Medication category', selectionCount: 1 },
      { ...question.medication.treatment, label: 'What it treats', selectionCount: 1 },
    ];
  }
  if (question.format === 'cloze') {
    return question.blanks.map(group => ({ ...group, selectionCount: 1 }));
  }
  const { condition, interventions, evaluations } = question.bowTie;
  return [
    { ...condition, selectionCount: 1 },
    { ...interventions, selectionCount: 2 },
    { ...evaluations, selectionCount: 2 },
  ];
}

export function isGroupedQuestion<Question extends { format: IQuizQuestion['format'] }>(
  question: Question,
): question is Extract<Question, { format: TGroupedQuestion['format'] }> {
  return question.format === 'cloze' || question.format === 'bow_tie'
    || question.format === 'medication';
}

export const adaptiveQuizContextSchema = z.object({
  focus: z.array(z.string()),
  previousPrompts: z.array(z.string()),
  sourceSections: z.array(z.object({ sourceId: z.string(), position: z.number() })),
});
export type IAdaptiveQuizContext = z.infer<typeof adaptiveQuizContextSchema>;

/** Identify invalid case runs without discarding unrelated, grounded questions. */
export function invalidCases(questions: IQuizQuestion[]) {
  const cases = new Map<string, { index: number; chart: z.infer<typeof caseStudySchema> }[]>();
  questions.forEach(({ caseStudy }, index) => {
    if (caseStudy) {
      const items = cases.get(caseStudy.id) ?? [];
      items.push({ index, chart: caseStudy });
      cases.set(caseStudy.id, items);
    }
  });
  return new Set([...cases].filter(([, items]) => {
    const first = items[0];
    return items.length < 2 || items.length > 3
      || (first.chart.feedbackVersion === 1 && (items.length !== 3 || !first.chart.diagnosisKind))
      || items.some(({ chart, index }, offset) =>
      index !== first.index + offset || chart.position !== offset + 1
      || chart.title !== first.chart.title || chart.assessment !== first.chart.assessment
      || chart.notes !== first.chart.notes || chart.feedbackVersion !== first.chart.feedbackVersion
      || chart.diagnosisKind !== first.chart.diagnosisKind);
  }).map(([id]) => id));
}

export function validAnswerKey(question: IQuizQuestion) {
  if (question.format === 'short_response') return false;
  const groups = isGroupedQuestion(question) ? responseGroups(question)
    : [{ id: 'choices', choices: question.choices,
      selectionCount: question.format === 'multiple_choice' ? 1 : question.correctChoiceIds.length }];
  const choiceIds = groups.flatMap(group => group.choices.map(choice => choice.id));
  const correct = new Set(question.correctChoiceIds);
  return new Set(choiceIds).size === choiceIds.length
    && new Set(groups.map(group => group.id)).size === groups.length
    && correct.size === question.correctChoiceIds.length
    && correct.size >= (question.format === 'select_all' ? 2 : 1)
    && correct.size === groups.reduce((total, group) => total + group.selectionCount, 0)
    && groups.every(group => group.choices.length > group.selectionCount
      && group.choices.filter(choice => correct.has(choice.id)).length === group.selectionCount);
}

export const generatedQuizSchema = z.object({
  title: z.string(),
  description: z.string().optional(),
  author: z.string().optional(),
  topic: z.string().optional(),
  tags: z.array(z.string()).optional(),
  model: z.string(),
  formatVersion: z.literal(2).optional(),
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
}).refine(quiz => quiz.formatVersion !== 2 || quiz.questions.every(validAnswerKey), {
  message: 'The quiz contains an invalid answer key.',
}).refine(quiz => !invalidCases(quiz.questions).size, {
  message: 'A linked case must contain two or three consecutive questions in chart order.',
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
