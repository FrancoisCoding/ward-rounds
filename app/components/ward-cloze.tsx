'use client';

import { ChevronDown } from 'lucide-react';
import { Fragment, useId } from 'react';
import { parseClozePrompt } from '@/lib/cloze-prompt';
import type { TAttemptQuestion } from '@/lib/ward-contract';
import { Select, SelectContent, SelectIcon, SelectItem, SelectTrigger, SelectValue } from './ui/select';

type TClozeQuestion = Extract<TAttemptQuestion, { format: 'cloze' }>;
type TClozeBlank = TClozeQuestion['blanks'][number];

interface IClozeAnswerProps {
  blank: TClozeBlank;
  value: string;
  index: number;
  isNext: boolean;
  isDisabled: boolean;
  showLabel: boolean;
  onChange: (value: string) => void;
}

function BlankNumber({ index }: { index: number }) {
  return (
    <span aria-hidden="true" className="inline-grid size-6 shrink-0 place-items-center rounded
      bg-ward-mint text-xs font-bold tabular-nums text-ward-forest">
      {index + 1}
    </span>
  );
}

function ClozeAnswer({
  blank, value, index, isNext, isDisabled, showLabel, onChange,
}: IClozeAnswerProps) {
  const name = `Blank ${index + 1}`;
  const label = showLabel && blank.label ? `${name}: ${blank.label}` : name;
  const items = blank.choices.map(choice => ({ value: `choice:${choice.id}`, label: choice.text }));
  return (
    <Select<string> modal={false} disabled={isDisabled} value={value ? `choice:${value}` : null}
      items={items}
      onValueChange={nextValue => onChange(nextValue?.startsWith('choice:') ? nextValue.slice(7) : '')}>
      <SelectTrigger type="button" aria-label={label} data-next={isNext}
        className="inline-flex min-h-12 w-full min-w-0 max-w-full cursor-pointer items-center gap-2
          rounded-md border border-input bg-card px-2.5 py-1.5 text-left text-base
          leading-snug text-foreground align-middle
          data-[next=true]:border-primary data-[next=true]:bg-ward-mint
          data-popup-open:border-primary data-popup-open:ring-2 data-popup-open:ring-primary
          disabled:cursor-not-allowed disabled:opacity-60">
        <BlankNumber index={index} />
        <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">
          <SelectValue placeholder={showLabel && blank.label ? blank.label : 'Choose answer'} />
        </span>
        <SelectIcon>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-primary" />
        </SelectIcon>
      </SelectTrigger>
      <SelectContent label={label}>
        {items.map(item => (
          <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
        ))}
        {value && <SelectItem value="clear" className="text-ward-muted">Clear answer</SelectItem>}
      </SelectContent>
    </Select>
  );
}

interface IClozeQuestionProps {
  question: TClozeQuestion;
  selected: string[];
  isDisabled: boolean;
  hasFeedback: boolean;
  onSelect: (blank: TClozeBlank, value: string) => void;
}

/** Present sentence blanks and one operable dropdown per blank at any viewport. */
export function WardCloze({
  question, selected, isDisabled, hasFeedback, onSelect,
}: IClozeQuestionProps) {
  const helpId = useId();
  const { parts, isInline } = parseClozePrompt(question.prompt, question.blanks);
  const values = question.blanks.map(blank =>
    blank.choices.find(choice => selected.includes(choice.id)));
  const next = values.findIndex(value => !value);
  const filled = values.filter(Boolean).length;

  function answer(index: number, showLabel = false) {
    const blank = question.blanks[index];
    return <ClozeAnswer blank={blank} index={index} value={values[index]?.id ?? ''}
      isNext={next === index} showLabel={showLabel} isDisabled={isDisabled}
      onChange={value => onSelect(blank, value)} />;
  }

  return (
    <fieldset disabled={isDisabled} aria-labelledby="ward-question"
      aria-describedby={hasFeedback ? undefined : helpId}
      className="m-0 mb-4 min-w-0 border-0 p-0">
      {!hasFeedback && (
        <p id={helpId} className="mb-2 text-sm text-ward-muted">
          Choose one answer for each blank.
        </p>
      )}
      <div className="m-0 break-words rounded-lg border border-ward-line bg-background p-3
        text-lg leading-loose text-foreground sm:p-4">
        {parts.map((part, position) => {
          if (part.type === 'text') return <Fragment key={position}>{part.text}</Fragment>;
          const value = values[part.index];
          return (
            <Fragment key={position}>
              <span className={isInline && !hasFeedback ? 'md:hidden' : undefined}>
                <span className="inline-flex max-w-full items-baseline gap-1 rounded bg-ward-mint
                  px-1.5 font-semibold leading-normal text-ward-forest">
                  <span className="sr-only">Blank </span>
                  <span>{part.index + 1}</span>{value && <span className="min-w-0 break-words">
                    <span aria-hidden="true">· </span>{value.text}
                  </span>}
                </span>
              </span>
              {isInline && !hasFeedback && (
                <div className="hidden max-w-full align-middle md:inline-block">
                  {answer(part.index)}
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
      {!hasFeedback && (
        <>
          <div className={`mt-3 grid gap-2 ${isInline ? 'md:hidden' : ''}`}>
            {question.blanks.map((blank, index) => (
              <Fragment key={blank.id}>{answer(index, !isInline)}</Fragment>
            ))}
          </div>
          <p role="status" className="mb-0 mt-2 text-sm text-ward-muted">
            {filled} of {question.blanks.length} blanks filled
          </p>
        </>
      )}
    </fieldset>
  );
}
