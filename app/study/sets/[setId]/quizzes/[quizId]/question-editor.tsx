'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Textarea } from '@/app/components/ui/textarea';
import { json, send } from '@/app/study/requests';
import { isGroupedQuestion, responseGroups, type IQuizQuestion } from '@/lib/quiz-contract';
import type { TOwnerQuiz } from '@/lib/quiz-detail';
import { applyQuestionEdit, QUESTION_TEXT_LIMIT, questionEditFields, questionEditSchema,
  reconcileQuestionDraft, savedQuizQuestionSchema, type TQuestionEdit,
} from '@/lib/quiz-question-edit';

interface IQuestionEditorProps {
  question: IQuizQuestion;
  revision: number;
  endpoint: string;
  queryKey: string[];
  onClose: () => void;
  onLoadLatest: () => Promise<TOwnerQuiz | null>;
}

const questionLabels = {
  multiple_choice: 'Multiple choice', select_all: 'Select all that apply',
  medication: 'Medication category and treatment',
  cloze: 'Dropdown cloze', bow_tie: 'Bow tie', short_response: 'Short response',
};

function editText(label: string, text: string, onChange: (value: string) => void) {
  return (
    <label className="grid gap-1 font-semibold">
      {label}
      <Textarea required maxLength={QUESTION_TEXT_LIMIT} rows={3} value={text}
        onChange={event => onChange(event.target.value)} />
    </label>
  );
}

/** Edit an existing question and preserve its draft if the save fails. */
export function QuizQuestionEditor({
  question, revision, endpoint, queryKey, onClose, onLoadLatest,
}: IQuestionEditorProps) {
  const [draft, setDraft] = useState(() => questionEditFields(question));
  const [base, setBase] = useState(() => ({
    revision, fields: questionEditFields(question),
  }));
  const [loadError, setLoadError] = useState('');
  const [validationError, setValidationError] = useState('');
  const [isLoading, setLoading] = useState(false);
  const [hasLoadedLatest, setLoadedLatest] = useState(false);
  const latestNotice = useRef<HTMLParagraphElement>(null);
  const prompt = useRef<HTMLTextAreaElement>(null);
  const headingId = useId();
  const answerGroupId = useId();
  const client = useQueryClient();

  const save = useMutation({
    mutationFn: (fields: TQuestionEdit) => send(
      `${endpoint}/questions/${encodeURIComponent(question.id)}`, savedQuizQuestionSchema,
      json('PATCH', { revision: base.revision, question: fields }),
    ),
    onSuccess: result => {
      client.setQueryData<TOwnerQuiz>(queryKey, current => current && ({
        ...current, revision: result.revision, quiz: { ...current.quiz,
          questions: current.quiz.questions.map(item =>
            item.id === result.question.id ? result.question : item),
        },
      }));
      toast.success('Question saved.');
      onClose();
    },
  });

  const isBusy = save.isPending || isLoading;
  const hasChanges = JSON.stringify(draft) !== JSON.stringify(questionEditFields(question));
  const groups = isGroupedQuestion(question) ? responseGroups(question)
    : [{ id: 'choices', label: 'Answer choices', choices: question.choices,
      selectionCount: question.format === 'multiple_choice' ? 1 : null }];

  useEffect(() => { prompt.current?.focus(); }, []);

  function handleCorrectChoice(ids: string[], id: string, isSingle: boolean, checked: boolean) {
    setDraft(current => ({
      ...current,
      correctChoiceIds: [
        ...current.correctChoiceIds.filter(choice =>
          isSingle ? !ids.includes(choice) : choice !== id),
        ...(checked ? [id] : []),
      ],
    }));
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy || !hasChanges || revision !== base.revision) return;
    const fields = questionEditSchema.safeParse(draft);
    if (!fields.success) {
      setValidationError('Fill in the question, answer wording, explanation, and tip.');
    } else if (!applyQuestionEdit(question, fields.data)) {
      setValidationError('Check the required number of correct answers in each group.');
    } else {
      setValidationError('');
      save.mutate(fields.data);
    }
  }

  async function handleLoadLatest() {
    setLoading(true);
    setLoadError('');
    try {
      const latest = await onLoadLatest();
      const latestQuestion = latest?.quiz.questions.find(item => item.id === question.id);
      if (!latest || !latestQuestion) {
        setLoadError('Could not load the latest question. Try again.');
        return;
      }
      const savedFields = questionEditFields(latestQuestion);
      setDraft(current => reconcileQuestionDraft(base.fields, current, savedFields));
      setBase({ revision: latest.revision, fields: savedFields });
      setLoadedLatest(true);
      save.reset();
      requestAnimationFrame(() => latestNotice.current?.focus());
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSave} aria-labelledby={headingId}
      className="my-3 space-y-4 rounded-lg border bg-card p-3 sm:p-4">
      <div>
        <h4 id={headingId} className="m-0 text-lg">Edit question</h4>
        <p className="m-0 text-sm text-muted-foreground">
          {questionLabels[question.format]} · Revision {base.revision + 1}
          {hasChanges && ' · Unsaved changes'}
        </p>
      </div>
      {hasLoadedLatest && (
        <p ref={latestNotice} tabIndex={-1} role="status"
          className="m-0 rounded-md bg-ward-mint p-2 text-sm text-primary">
          Your edits were kept, and untouched fields were refreshed. Compare your draft with the
          latest saved question above before saving.
        </p>
      )}
      <fieldset disabled={isBusy} className="m-0 grid min-w-0 gap-4 border-0 p-0">
        <label className="grid gap-1 font-semibold">
          Question prompt
          <Textarea ref={prompt} required rows={3} maxLength={QUESTION_TEXT_LIMIT}
            value={draft.prompt}
            onChange={event => setDraft({ ...draft, prompt: event.target.value })} />
        </label>
        {draft.medicationName !== undefined && (
          <label className="grid gap-1 font-semibold">
            Medication name
            <Input className="h-11" required maxLength={180} value={draft.medicationName}
              onChange={event => setDraft(current => ({
                ...current, medicationName: event.target.value,
              }))} />
          </label>
        )}
        {draft.chart && (
          <div className="grid gap-3 sm:grid-cols-2">
            {editText('Patient assessment', draft.chart.assessment, assessment => {
              setDraft(current => current.chart
                ? { ...current, chart: { ...current.chart, assessment } } : current);
            })}
            {editText('Nurse notes', draft.chart.notes, notes => {
              setDraft(current => current.chart
                ? { ...current, chart: { ...current.chart, notes } } : current);
            })}
          </div>
        )}
        {groups.filter(group => group.choices.length > 0).map(group => (
          <fieldset key={group.id}
            className="m-0 grid min-w-0 gap-3 rounded-md border p-3">
            <legend className="px-1 font-semibold">{group.label}</legend>
            <p className="m-0 text-sm text-muted-foreground">
              {group.selectionCount === null && 'Mark two or more correct answers.'}
              {group.selectionCount === 1 && 'Mark one correct answer.'}
              {group.selectionCount === 2 && 'Mark two correct answers.'}
            </p>
            {group.choices.map((choice, index) => (
              <div key={choice.id} className="grid gap-1 sm:grid-cols-[1fr_auto] sm:items-end">
                <label className="grid min-w-0 gap-1 text-sm font-semibold">
                  Option {index + 1}
                  <Input className="h-11" required maxLength={QUESTION_TEXT_LIMIT}
                    value={draft.choices.find(item => item.id === choice.id)?.text ?? ''}
                    onChange={event => {
                      const text = event.target.value;
                      setDraft(current => ({ ...current, choices: current.choices.map(item =>
                        item.id === choice.id ? { ...item, text } : item) }));
                    }} />
                </label>
                <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                  <input type={group.selectionCount === 1 ? 'radio' : 'checkbox'}
                    name={`${answerGroupId}-${group.id}`}
                    className="size-5 accent-primary"
                    checked={draft.correctChoiceIds.includes(choice.id)}
                    onChange={event => handleCorrectChoice(group.choices.map(item => item.id),
                      choice.id, group.selectionCount === 1, event.target.checked)} />
                  Correct option {index + 1}
                </label>
              </div>
            ))}
          </fieldset>
        ))}
        {draft.rubric.map((item, index) => (
          <fieldset key={index} className="m-0 grid min-w-0 gap-3 rounded-md border p-3">
            <legend className="px-1 font-semibold">Rubric criterion {index + 1}</legend>
            {editText('Criterion', item.criterion, criterion => setDraft(current => ({
              ...current, rubric: current.rubric.map((entry, position) =>
                position === index ? { ...entry, criterion } : entry),
            })))}
            <label className="grid gap-1 font-semibold">
              Weight (%)
              <Input className="h-11 w-28" type="number" required max={100} step="any"
                value={item.weight || ''} onChange={event => {
                  const weight = Number(event.target.value);
                  setDraft(current => ({ ...current, rubric: current.rubric.map(
                    (entry, position) => position === index ? { ...entry, weight } : entry,
                  ) }));
                }} />
            </label>
          </fieldset>
        ))}
        {editText('Explanation', draft.rationale, rationale => setDraft({ ...draft, rationale }))}
        {editText('Test-taking tip', draft.tip, tip => setDraft({ ...draft, tip }))}
      </fieldset>
      {(validationError || loadError || save.error) && (
        <p role="alert" className="m-0 text-destructive">
          {loadError || validationError || save.error?.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-11"
          disabled={isBusy || !hasChanges || revision !== base.revision}>
          {save.isPending ? 'Saving…' : 'Save question'}
        </Button>
        <Button type="button" variant="outline" className="min-h-11"
          disabled={isBusy} onClick={onClose}>Cancel question edit</Button>
        {(save.isError || revision !== base.revision) && (
          <Button type="button" variant="outline" className="min-h-11"
            disabled={isBusy} onClick={() => void handleLoadLatest()}>
            {isLoading ? 'Loading latest revision…' : 'Load latest question revision'}
          </Button>
        )}
      </div>
    </form>
  );
}
