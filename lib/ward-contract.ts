import type { IQuizQuestion, TDifficulty } from './quiz-contract';

export const WARD_PASS_SCORE = 80;
export const MAX_WARD_QUESTIONS = 5;
export const MIN_WARD_QUESTIONS = 2;

export interface IWardSummary {
  index: number;
  title: string;
  questionCount: number;
  scoredQuestionCount: number;
  isUnlocked: boolean;
  hasFinished: boolean;
  bestScore: number | null;
  activeAttemptId: string | null;
}

export interface IWardMap {
  title: string;
  difficulty: TDifficulty;
  wards: IWardSummary[];
  hasMisses?: boolean;
  previousAttempts: { id: string; title: string; isComplete: boolean }[];
}

export interface IWardScoreboard {
  bestPoints: number | null;
  hasOlderAttempts: boolean;
  recentAttempts: {
    id: string;
    accuracy: number | null;
    points: number | null;
    completedAt: string;
  }[];
}

export interface ISavedAnswer {
  questionId: string;
  choiceIds: string[];
  response: string;
  score: number;
  speedPoints?: number;
  elapsedMs?: number | null;
  isReview?: boolean;
  rubric?: { criterion: string; weight: number; earned: number; explanation: string }[];
}

export type TAttemptQuestion = Pick<IQuizQuestion, 'id' | 'prompt' | 'format' | 'topic' | 'choices'>;

export interface IAttemptView {
  id: string;
  quizId: string;
  wardIndex: number;
  isPreviousLayout: boolean;
  title: string;
  cursor: number;
  questionCount: number;
  scoredQuestionCount: number;
  isPaused?: boolean;
  questionStartedAt: string | null;
  questionElapsedMs: number | null;
  completedAt: string | null;
  score: number | null;
  accuracyPoints: number;
  speedPoints: number;
  totalPoints: number | null;
  usesSpeedPoints: boolean;
  question: TAttemptQuestion;
  feedback: (Omit<ISavedAnswer, 'rubric'> & Pick<IQuizQuestion,
    'correctChoiceIds' | 'rationale' | 'tip' | 'citations' | 'rubric'> & {
    previousGrade?: ISavedAnswer['rubric'];
  }) | null;
}
