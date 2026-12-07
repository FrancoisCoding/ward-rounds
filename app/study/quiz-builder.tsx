import type { FormEvent, ReactNode, Ref } from 'react';
import { Zap } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { NativeSelect, NativeSelectOption } from '@/app/components/ui/native-select';
import { difficulties, type TDifficulty } from '@/lib/quiz-contract';

const labels = {
  easy: 'Easy · Recognize clear cues',
  medium: 'Medium · Prioritize and compare',
  hard: 'Hard · Combine cues and make decisions',
};

interface IQuizBuilderProps {
  materials: ReactNode;
  feedback?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
  difficulty: TDifficulty;
  isPending: boolean;
  canGenerate: boolean;
  onDifficultyChange: (value: TDifficulty) => void;
  onGenerate: () => void;
}

/** Present the real quiz-generation form without source, job, or mutation effects. */
export function QuizBuilder({
  materials,
  feedback,
  headingRef,
  difficulty,
  isPending,
  canGenerate,
  onDifficultyChange,
  onGenerate,
}: IQuizBuilderProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canGenerate) onGenerate();
  }
  return (
    <Card role="region" aria-labelledby="generation-heading" className="gap-4">
      <CardHeader className="flex items-center gap-3 px-4 sm:px-6">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-lg
              bg-ward-mint text-primary"
        >
          <Zap aria-hidden="true" />
        </span>
        <div>
          <h2
            className="m-0 scroll-mt-4 text-xl"
            id="generation-heading"
            ref={headingRef}
            tabIndex={-1}
          >
            Build a practice quiz
          </h2>
          <p className="m-0 text-sm text-muted-foreground">From your selected materials.</p>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3 px-4 sm:px-6">
        {materials}
        <form
          className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"
          onSubmit={handleSubmit}
        >
          <div className="grid min-w-0 gap-1.5 text-sm font-bold">
            <label htmlFor="quiz-difficulty">Difficulty</label>
            <NativeSelect
              id="quiz-difficulty"
              className="min-h-11"
              value={difficulty}
              onChange={(event) => {
                const value = difficulties.find((item) => item === event.target.value);
                if (value) onDifficultyChange(value);
              }}
            >
              {difficulties.map((value) => (
                <NativeSelectOption key={value} value={value}>
                  {labels[value]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <Button className="min-h-11 w-full font-bold" disabled={!canGenerate}>
            <Zap aria-hidden="true" />
            {isPending ? 'Queueing…' : 'Generate quiz'}
          </Button>
        </form>
        {feedback}
      </CardContent>
    </Card>
  );
}
