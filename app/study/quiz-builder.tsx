import type { FormEvent, ReactNode, Ref } from 'react';
import { Zap } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { difficulties, type TDifficulty } from '@/lib/quiz-contract';

const levels: Record<TDifficulty, { name: string; description: string; pips: string }> = {
  easy: { name: 'Easy', description: 'Clear cues and one decision at a time.', pips: '■□□' },
  medium: { name: 'Medium', description: 'Weigh similar answers and pick what comes first. May include patient cases.', pips: '■■□' },
  hard: { name: 'Hard', description: 'Several reasoning steps with competing priorities. May include patient cases.', pips: '■■■' },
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
    <section aria-labelledby="generation-heading" className="arcade-panel grid min-w-0 gap-6 p-5 sm:p-7">
      <div className="grid gap-1.5">
        <p className="pixel-label m-0" aria-hidden="true">New game</p>
        <h2 className="m-0 scroll-mt-4" id="generation-heading" ref={headingRef} tabIndex={-1}>
          Build a practice quiz
        </h2>
      </div>
      {materials}
      <form className="grid min-w-0 justify-items-start gap-6" onSubmit={handleSubmit}>
        <fieldset className="m-0 w-full">
          <legend className="mb-3 p-0 font-extrabold">Difficulty</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {difficulties.map((value) => (
              <label key={value} className="relative flex min-h-28 cursor-pointer flex-col gap-2.5
                  rounded-[0.875rem] border-2 border-border bg-background p-4 text-muted-foreground
                  has-checked:border-primary has-checked:bg-success has-checked:text-soft-ink
                  has-focus-visible:outline-3 has-focus-visible:outline-offset-4
                  has-focus-visible:outline-gold">
                <input type="radio" name="difficulty" value={value} aria-label={levels[value].name}
                  checked={difficulty === value} onChange={() => onDifficultyChange(value)}
                  className="absolute inset-0 m-0 size-full cursor-pointer opacity-0" />
                <span className="flex items-center justify-between gap-2">
                  <span className="text-lg font-extrabold text-foreground">{levels[value].name}</span>
                  <span aria-hidden="true" className={'font-pixel text-[0.625rem] '
                    + (difficulty === value ? 'text-primary' : 'text-dim')}>{levels[value].pips}</span>
                </span>
                <span className="text-sm leading-snug">{levels[value].description}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Button size="lg" disabled={!canGenerate}>
          <Zap aria-hidden="true" className="fill-current" />
          {isPending ? 'Queueing…' : `Generate ${difficulty} quiz`}
        </Button>
      </form>
      {feedback}
    </section>
  );
}
