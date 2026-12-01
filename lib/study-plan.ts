export interface IStudyProgressRow {
  label: string;
  practiced: number;
  correct: number;
}

export interface IStudyTask {
  title: string;
  description: string;
  quizId: string | null;
  date: string | null;
}

export interface IStudyPlan {
  title: string;
  examDate: string | null;
  topics: IStudyProgressRow[];
  skills: IStudyProgressRow[];
  tasks: IStudyTask[];
}
