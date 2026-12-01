export const difficulties = ['easy', 'medium', 'hard'] as const;
export const MAX_QUIZ_QUESTIONS = 80;
export type TDifficulty = typeof difficulties[number];

export interface IQuizCitation {
  sourceId: string;
  sourceTitle: string;
  position: number;
  label: string;
  evidence: string;
  evidenceType?: 'quote' | 'visual';
}

export interface IQuizQuestion {
  id: string;
  prompt: string;
  originalPrompt: string | null;
  format: 'multiple_choice' | 'select_all' | 'short_response';
  topic: string;
  skill: string;
  choices: { id: string; text: string }[];
  correctChoiceIds: string[];
  rubric: { criterion: string; weight: number }[];
  rationale: string;
  tip: string;
  citations: IQuizCitation[];
}

export interface IAdaptiveQuizContext {
  focus: string[];
  previousPrompts: string[];
  sourceSections: { sourceId: string; position: number }[];
}

export interface IGeneratedQuiz {
  title: string;
  model: string;
  questions: IQuizQuestion[];
  objectives: { title: string; status: 'covered' | 'gap'; detail: string; questionIds: string[] }[];
  sourceIssues: { citation: IQuizCitation; detail: string }[];
  supplemental: { title: string; detail: string; citations: IQuizCitation[] }[];
  coverageNotes?: string[];
  progressOriginQuizId?: string;
}

export interface IQuizJob {
  id: string;
  difficulty: TDifficulty;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  created_at: string;
  updated_at: string;
  error_message: string | null;
}
