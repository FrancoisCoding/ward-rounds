import type { ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader } from '@/app/components/ui/card';
import { cardKinds } from '@/lib/study-activities';

type TCardKind = (typeof cardKinds)[number];

export const activityLibraryClassName =
  'mx-auto max-w-5xl wrap-anywhere px-4 py-8 sm:px-6 ' +
  '[&_[data-slot=button]]:min-h-11 [&_select]:min-h-11 ' +
  '[&_input:not([type=checkbox]):not([type=radio])]:min-h-11';

/** Share the vocabulary and legacy scenario heading without data or navigation side effects. */
export function ActivityLibraryHeader({
  kind,
  onKindChange,
}: {
  kind: 'scenario' | 'vocabulary';
  onKindChange: (kind: 'scenario' | 'vocabulary') => void;
}) {
  return (
    <>
      <header>
        <h1 className="mb-2 text-3xl">
          {kind === 'scenario' ? 'Patient scenario history' : 'Vocabulary decks'}
        </h1>
        <p className="m-0 text-muted-foreground">
          Patient cases are now included in medium and hard quizzes. Build vocabulary here or
          revisit earlier scenarios.
        </p>
      </header>
      <nav aria-label="Study activities" className="flex flex-wrap gap-2">
        {(['scenario', 'vocabulary'] as const).map((value) => (
          <Button
            key={value}
            aria-pressed={kind === value}
            variant={kind === value ? 'secondary' : 'outline'}
            className="min-h-11"
            onClick={() => {
              onKindChange(value);
            }}
          >
            {value === 'scenario' ? 'Scenario history' : 'Vocabulary'}
          </Button>
        ))}
      </nav>{' '}
    </>
  );
}

/** Render controlled vocabulary-generation inputs without creating jobs or loading sources. */
export function VocabularyBuilder({
  materials,
  variants,
  isPending,
  canGenerate,
  onGenerate,
  onVariantToggle,
}: {
  materials: ReactNode;
  variants: TCardKind[];
  isPending: boolean;
  canGenerate: boolean;
  onGenerate: () => void;
  onVariantToggle: (kind: TCardKind, isSelected: boolean) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <h2 className="m-0 text-xl">Build vocabulary cards</h2>
      </CardHeader>
      <CardContent className="grid gap-4">
        {materials}
        <fieldset className="grid gap-3 md:grid-cols-3">
          <legend className="mb-2 text-sm font-semibold">Card types</legend>
          {cardKinds.map((value) => {
            const format = {
              basic: {
                title: 'Term → definition',
                description: 'Recall what a term means.',
                prompt: 'Tachycardia',
                answer: 'An abnormally fast heart rate.',
              },
              reverse: {
                title: 'Definition → term',
                description: 'Name the term from its meaning.',
                prompt: 'An abnormally fast heart rate.',
                answer: 'Tachycardia',
              },
              cloze: {
                title: 'Fill in the blank',
                description: 'Recall a missing word in context.',
                prompt: 'An abnormally fast heart rate is called ____.',
                answer: 'Tachycardia',
              },
            }[value];
            const isSelected = variants.includes(value);
            return (
              <label
                key={value}
                className="grid cursor-pointer content-start gap-3 rounded-lg border
                        border-border bg-card p-4 has-[:checked]:border-primary
                        has-[:checked]:bg-accent/40 has-[:focus-visible]:ring-2
                        has-[:focus-visible]:ring-ring"
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <input
                    type="checkbox"
                    aria-label={format.title}
                    className="size-5 shrink-0 accent-primary"
                    checked={isSelected}
                    onChange={(event) => onVariantToggle(value, event.target.checked)}
                  />
                  {format.title}
                </span>
                <span className="text-sm text-muted-foreground">{format.description}</span>
                <span className="grid gap-2 border-t border-border pt-3 text-sm">
                  <span>
                    <span className="font-semibold">Prompt: </span>
                    {format.prompt}
                  </span>
                  <span>
                    <span className="font-semibold">Answer: </span>
                    {format.answer}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>
        {!variants.length && (
          <p role="status" className="m-0 text-sm text-muted-foreground">
            Choose at least one card type to generate a deck.
          </p>
        )}
        <Button
          className="min-h-11 justify-self-start"
          disabled={isPending || !canGenerate || !variants.length}
          onClick={onGenerate}
        >
          {isPending && (
            <LoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          )}
          {isPending ? 'Queueing…' : 'Generate vocabulary'}
        </Button>
        {isPending && <p role="status">Preparing generation…</p>}
      </CardContent>
    </Card>
  );
}
