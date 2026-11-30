import type { IQuizQuestion, TDifficulty } from './quiz-contract';

export const WARD_PASS_SCORE = 80;
export const MAX_WARD_QUESTIONS = 5;

export interface IWardSummary {
  index: number;
  title: string;
  questionCount: number;
  isUnlocked: boolean;
  bestScore: number | null;
  activeAttemptId: string | null;
}

export interface IWardMap {
  title: string;
  difficulty: TDifficulty;
  wards: IWardSummary[];
}

export interface IAnswerGrade {
  score: number;
  rubric: { criterion: string; weight: number; earned: number; explanation: string }[];
}

export interface ISavedAnswer extends IAnswerGrade {
  questionId: string;
  choiceIds: string[];
  response: string;
}

export type TAttemptQuestion = Pick<IQuizQuestion, 'id' | 'prompt' | 'format' | 'topic' | 'choices'>;

export interface IAttemptView {
  id: string;
  quizId: string;
  wardIndex: number;
  title: string;
  cursor: number;
  questionCount: number;
  timed: boolean;
  startedAt: string;
  completedAt: string | null;
  score: number | null;
  question: TAttemptQuestion;
  feedback: (ISavedAnswer & Pick<IQuizQuestion,
    'correctChoiceIds' | 'rationale' | 'tip' | 'citations'>) | null;
}
