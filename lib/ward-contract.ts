import { z } from 'zod';
import { parseClozePrompt } from './cloze-prompt';
import { medicationSchema, bowTieSchema, clozeSchema, difficulties, isGroupedQuestion,
  quizQuestionDetailsSchema, responseGroups, MAX_QUIZ_QUESTIONS,
  type IQuizQuestion } from './quiz-contract';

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

/** An owner-only best from completed runs with matching scoring and timing. */
export const comparisonSchema = z.object({
  accuracy: z.number().nullable(), points: z.number().nullable(),
});

export const wardScoreboardSchema = z.object({
  comparison: comparisonSchema.optional(),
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
export const savedAnswerSchema = z.object({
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

const attemptQuestionDetails = quizQuestionDetailsSchema.pick({
  id: true, prompt: true, topic: true, choices: true, caseStudy: true,
}).extend({ caseUpdates: z.array(z.string()).optional() });
export const attemptQuestionSchema = z.discriminatedUnion('format', [
  attemptQuestionDetails.extend({ format: z.enum(['multiple_choice', 'select_all', 'short_response']) }),
  attemptQuestionDetails.extend({ format: z.literal('medication'), medication: medicationSchema }),
  attemptQuestionDetails.extend({ format: z.literal('cloze'), blanks: clozeSchema }),
  attemptQuestionDetails.extend({ format: z.literal('bow_tie'), bowTie: bowTieSchema }),
]);
export type TAttemptQuestion = z.infer<typeof attemptQuestionSchema>;

/** Project a playable question without its answer key or rationale. */
export function presentWardQuestion(question: IQuizQuestion, caseUpdates: string[] | undefined,
  order: (choices: IQuizQuestion['choices']) => IQuizQuestion['choices']): TAttemptQuestion {
  const { id, prompt, topic, caseStudy } = question;
  const details = { id, prompt, topic, choices: order(question.choices), caseStudy, caseUpdates };
  switch (question.format) {
    case 'medication':
      return { ...details, format: 'medication', medication: {
        name: question.medication.name,
        category: { ...question.medication.category,
          choices: order(question.medication.category.choices) },
        treatment: { ...question.medication.treatment,
          choices: order(question.medication.treatment.choices) },
      } };
    case 'cloze':
      return { ...details, format: 'cloze', blanks: question.blanks.map(group => ({
        ...group, choices: order(group.choices),
      })) };
    case 'bow_tie': {
      const { condition, interventions, evaluations } = question.bowTie;
      return { ...details, format: 'bow_tie', bowTie: {
        ...question.bowTie,
        condition: { ...condition, choices: order(condition.choices) },
        interventions: { ...interventions, choices: order(interventions.choices) },
        evaluations: { ...evaluations, choices: order(evaluations.choices) },
      } };
    }
    case 'multiple_choice':
    case 'select_all':
    case 'short_response':
      return { ...details, format: question.format };
  }
}

export const answerBreakdownSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('groups'),
    groups: z.array(z.object({
      id: z.string(), label: z.string(), submitted: z.array(z.string()),
      correct: z.array(z.string()), earned: z.number(), possible: z.number(),
    })),
  }),
  z.object({
    type: z.literal('select_all'),
    correct: z.array(z.string()), incorrect: z.array(z.string()), missed: z.array(z.string()),
    deductions: z.number(), earned: z.number(), possible: z.number(), isAllOrNothing: z.boolean(),
  }),
]);
export type TAnswerBreakdown = z.infer<typeof answerBreakdownSchema>;

const partialCreditSchema = z.array(z.object({
  id: z.string(), prompt: z.string(), score: z.number(), breakdown: answerBreakdownSchema.optional(),
}));

/** Explain saved marks using the question and format version pinned to the answer. */
export function explainWardAnswer(
  question: IQuizQuestion, answer: Pick<ISavedAnswer, 'choiceIds' | 'score'>, formatVersion?: 2,
): TAnswerBreakdown | undefined {
  const selected = new Set(answer.choiceIds);
  const key = new Set(question.correctChoiceIds);
  if (isGroupedQuestion(question)) {
    return {
      type: 'groups',
      groups: responseGroups(question).map((group, index) => {
        const correct = group.choices.filter(choice => key.has(choice.id));
        return {
          id: group.id,
          label: question.format === 'cloze' ? `Blank ${index + 1}` : group.label,
          submitted: group.choices.filter(choice => selected.has(choice.id)).map(choice => choice.text),
          correct: correct.map(choice => choice.text),
          earned: correct.filter(choice => selected.has(choice.id)).length,
          possible: group.selectionCount,
        };
      }),
    };
  }
  if (question.format !== 'select_all') return undefined;

  const correct = question.choices.filter(choice => key.has(choice.id) && selected.has(choice.id));
  const incorrect = question.choices.filter(choice => !key.has(choice.id) && selected.has(choice.id));
  const missed = question.choices.filter(choice => key.has(choice.id) && !selected.has(choice.id));
  const isAllOrNothing = formatVersion !== 2;
  return {
    type: 'select_all',
    correct: correct.map(choice => choice.text),
    incorrect: incorrect.map(choice => choice.text),
    missed: missed.map(choice => choice.text),
    deductions: isAllOrNothing ? 0 : incorrect.length,
    earned: isAllOrNothing ? Number(answer.score === 100)
      : Math.max(0, correct.length - incorrect.length),
    possible: isAllOrNothing ? 1 : key.size,
    isAllOrNothing,
  };
}

/** List structured items that lost credit at the end of a ward. */
export function partialCreditForWard(questions: IQuizQuestion[],
  answers: Pick<ISavedAnswer, 'choiceIds' | 'questionId' | 'score'>[], formatVersion?: 2) {
  return questions.flatMap(question => {
    const answer = answers.find(item => item.questionId === question.id);
    if (!answer || answer.score >= 100) return [];
    const breakdown = explainWardAnswer(question, answer, formatVersion);
    if (!breakdown) return [];
    const prompt = question.format === 'cloze'
      ? parseClozePrompt(question.prompt, question.blanks).parts.map(part =>
        part.type === 'text' ? part.text : `Blank ${part.index + 1}`).join('')
      : question.prompt;
    return [{ id: question.id, prompt, score: answer.score, breakdown }];
  });
}

export const answerFeedbackSchema = savedAnswerSchema.extend({
  ...quizQuestionDetailsSchema.pick({
    correctChoiceIds: true, rationale: true, tip: true, citations: true, rubric: true,
  }).shape,
  previousGrade: gradedRubricSchema.optional(),
  breakdown: answerBreakdownSchema.optional(),
});

export const completedReviewItemSchema = z.object({
  position: z.number().int().positive(),
  question: attemptQuestionSchema,
  feedback: answerFeedbackSchema,
});
export type TCompletedReviewItem = z.infer<typeof completedReviewItemSchema>;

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
  comparison: comparisonSchema.optional(),
  correctStreak: z.number().int().nonnegative().optional(),
  partialCredit: partialCreditSchema.optional(),
  completedReview: z.array(completedReviewItemSchema).max(MAX_QUIZ_QUESTIONS).optional(),
  question: attemptQuestionSchema,
  submittedAnswer: z.object({
    choiceIds: z.array(z.string()), response: z.string(), elapsedMs: z.number().nullable(),
  }).optional(),
  caseReview: z.array(z.object({
    question: attemptQuestionSchema, feedback: answerFeedbackSchema,
  })).optional(),
  feedback: answerFeedbackSchema.nullable(),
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
