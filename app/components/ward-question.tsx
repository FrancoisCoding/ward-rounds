'use client';

import { Timer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { isGroupedQuestion, responseGroups } from '@/lib/quiz-contract';
import { canSubmitChoices } from '@/lib/solo-scoring';
import type { IAttemptView } from '@/lib/ward-contract';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { WardCloze } from './ward-cloze';
import { SegmentedProgress } from './segmented-progress';
import { RationaleHighlights } from './rationale-highlights';
import QuizCitations from './quiz-citations';
import { useGameAudio } from './game-audio';
import { QuizCaseReview } from './quiz-case-review';
import { ExplanationSequence } from './explanation-sequence';
import { MedicalAccent } from './medical-accent';
import { QuizReward } from './quiz-reward';

const panel = 'arcade-panel p-4 sm:p-7';

/** Display a count-up clock using the saved server elapsed time. */
export function ElapsedTimer({ elapsedAtRead, elapsedMs, paused }: {
  elapsedAtRead: number;
  elapsedMs?: number | null;
  paused: boolean;
}) {
  const [elapsed, setElapsed] = useState(elapsedAtRead);
  const anchor = useRef({ elapsed: elapsedAtRead, time: 0 });
  useEffect(() => {
    anchor.current = { elapsed: elapsedAtRead, time: performance.now() };
  }, [elapsedAtRead]);
  useEffect(() => {
    if (elapsedMs != null || paused) return;
    const update = () => setElapsed(anchor.current.elapsed + performance.now() - anchor.current.time);
    update();
    const interval = setInterval(update, 250);
    return () => clearInterval(interval);
  }, [elapsedAtRead, elapsedMs, paused]);
  const shownSeconds = Math.floor((elapsedMs ?? elapsed) / 1000);
  const value = `${Math.floor(shownSeconds / 60)}:${String(shownSeconds % 60).padStart(2, '0')}`;
  return <span className="inline-flex items-center gap-2"><Timer aria-hidden="true" />
    <span role="timer" aria-label="Elapsed time" aria-live="off"
      className="tabular-nums">{value}</span></span>;
}

export function WardQuestion({ attempt, isSaving, onAnswer, onNext, onTogglePause, isSample, focusPrompt = true }: {
  attempt: IAttemptView;
  isSaving: boolean;
  onAnswer: (choiceIds: string[], response: string) => void;
  onNext: () => void;
  onTogglePause?: () => void;
  isSample?: boolean;
  focusPrompt?: boolean;
}) {
  const [choices, setChoices] = useState<string[]>([]);
  const [response, setResponse] = useState('');
  const promptRef = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLHeadingElement>(null);
  const submittedRef = useRef<HTMLHeadingElement>(null);
  const audio = useGameAudio();
  const audioTicking = audio?.ticking;
  const audioCue = audio?.cue;
  const { question, feedback } = attempt;
  const playedFeedback = useRef<string | null>(feedback?.questionId ?? null);
  const hasSubmitted = useRef(false);
  const [isFresh, setFresh] = useState(false);
  const hasFeedback = Boolean(feedback);
  const isSubmitted = Boolean(attempt.submittedAnswer);
  const isLocked = hasFeedback || isSubmitted;
  const isShort = question.format === 'short_response';
  const allowsMultiple = question.format === 'select_all';
  const groups = isGroupedQuestion(question) ? responseGroups(question) : null;
  const canSubmit = isShort ? Boolean(response.trim()) : canSubmitChoices(question, choices);
  const selected = feedback?.choiceIds ?? attempt.submittedAnswer?.choiceIds ?? choices;
  useEffect(() => {
    if (hasFeedback) feedbackRef.current?.focus();
    else if (isSubmitted) submittedRef.current?.focus();
    else if (focusPrompt) promptRef.current?.focus();
  }, [hasFeedback, isSubmitted, focusPrompt]);
  useEffect(() => {
    audioTicking?.(!attempt.isPaused && !isSaving && !isLocked && attempt.usesSpeedPoints && !isShort);
    return () => audioTicking?.(false);
  }, [audioTicking, attempt.isPaused, isSaving, isLocked, attempt.usesSpeedPoints, isShort]);
  useEffect(() => {
    if (feedback && !isShort && !isSaving && playedFeedback.current !== feedback.questionId) {
      playedFeedback.current = feedback.questionId;
      const score = attempt.caseReview
        ? attempt.caseReview.reduce((sum, item) => sum + item.feedback.score, 0) / attempt.caseReview.length
        : feedback.score;
      audioCue?.(score === 100 ? 'correct' : score > 0 ? 'partial' : 'incorrect');
    }
  }, [audioCue, feedback, isShort, isSaving, attempt.caseReview]);

  useEffect(() => {
    if (!hasSubmitted.current || isSaving || (!hasFeedback && !isSubmitted)) return;
    hasSubmitted.current = false;
    setFresh(true);
  }, [hasFeedback, isSubmitted, isSaving]);
  useEffect(() => {
    if (!isFresh) return;
    const timeout = setTimeout(() => setFresh(false), 1200);
    return () => clearTimeout(timeout);
  }, [isFresh]);

  function choiceOutcome(id: string) {
    if (!feedback) return undefined;
    if (feedback.correctChoiceIds.includes(id)) return 'correct';
    return feedback.choiceIds.includes(id) ? 'wrong' : 'dim';
  }

  function handleSelection() {
    audio?.begin();
    audioCue?.('selection');
  }

  return (
    <>
      <section className={panel} aria-labelledby="ward-question">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-extrabold text-ward-muted">
          <span>Question {attempt.cursor + 1} of {attempt.questionCount}</span>
          {attempt.questionElapsedMs !== null && (!isShort || !attempt.usesSpeedPoints) && (
            <ElapsedTimer elapsedAtRead={attempt.questionElapsedMs}
              elapsedMs={feedback?.elapsedMs ?? attempt.submittedAnswer?.elapsedMs
                ?? (attempt.isPaused ? attempt.questionElapsedMs : null)}
              paused={isSaving || isLocked || Boolean(attempt.isPaused)} />
          )}
        </div>
        {attempt.usesSpeedPoints && attempt.questionElapsedMs !== null && !isLocked && onTogglePause && (
          <Button variant="ghost" type="button" className="min-h-11"
            onClick={() => { if (attempt.isPaused) audio?.begin(); onTogglePause(); }} disabled={isSaving}>
            {attempt.isPaused ? 'Resume timer' : 'Pause timer'}
          </Button>
        )}
        {attempt.isPaused && <p role="status">Timer paused. Resume to answer.</p>}
        <SegmentedProgress className="mb-5" label="Ward progress" max={attempt.questionCount}
          value={attempt.cursor + Number(hasFeedback)} current={attempt.cursor} />
        {attempt.cursor === 0 && !isLocked && <MedicalAccent kind="entrance" />}
        {question.caseStudy && (
          <aside aria-label="Patient chart" className="mb-4 rounded-lg bg-ward-mint p-3">
            <h3>{question.caseStudy.title}</h3>
            <p><strong>Assessment</strong> {question.caseStudy.assessment}</p>
            <p><strong>Nursing notes</strong> {question.caseStudy.notes}</p>
            {question.caseUpdates?.map((update, index) => (
              <p key={index}><strong>Chart update {index + 1}</strong> {update}</p>
            ))}
          </aside>
        )}
        {question.format === 'bow_tie' && (
          <aside aria-label="Bow tie patient assessment" className="mb-4 rounded-lg bg-ward-mint p-3">
            <p><strong>Assessment</strong> {question.bowTie.assessment}</p>
            <p className="m-0"><strong>Nursing notes</strong> {question.bowTie.notes}</p>
          </aside>
        )}
        <h2 ref={promptRef} id="ward-question" tabIndex={-1}>
          {question.format === 'cloze' ? 'Complete the sentence' : question.prompt}
        </h2>
        {question.format === 'medication' && (
          <p className="mb-4 rounded-lg bg-ward-mint px-4 py-3 font-semibold wrap-anywhere">
            Medication: {question.medication.name}
          </p>
        )}
        {question.caseStudy?.feedbackVersion === 1 && (
          <p className="text-sm font-semibold text-primary">
            Patient case · Stage {question.caseStudy.position} of 3 ·{' '}
            {question.caseStudy.position === 1 ? 'Priority action' : question.caseStudy.position === 2
              ? question.caseStudy.diagnosisKind === 'nursing_diagnosis' ? 'Nursing diagnosis' : 'Medical condition'
              : 'Continued care'}. Results unlock after all three stages.
          </p>
        )}
        {allowsMultiple && <p>Select all that apply.</p>}
        {isShort && !feedback?.previousGrade && (
          <p className="text-ward-muted">Unscored self-review</p>
        )}
        <form onSubmit={event => {
          event.preventDefault();
          if (!isSaving && !attempt.isPaused && canSubmit && !isLocked) {
            hasSubmitted.current = true;
            onAnswer(choices, response.trim());
          }
        }}>
          {isShort ? (
            <label className="mb-4 grid gap-2 font-bold">
              Your response
              <Textarea aria-describedby="ward-question" value={feedback?.response ?? response}
                onChange={event => {
                  if (!response) handleSelection();
                  setResponse(event.target.value);
                }}
                readOnly={isLocked || isSaving} maxLength={600} rows={4}
                className="w-full font-normal" />
            </label>
          ) : question.format === 'cloze' ? (
            <WardCloze question={question} selected={selected} hasFeedback={isLocked}
              isDisabled={isLocked || isSaving || Boolean(attempt.isPaused)}
              onSelect={(blank, value) => {
                handleSelection();
                const ids = new Set(blank.choices.map(choice => choice.id));
                setChoices(current => [...current.filter(id => !ids.has(id)), ...(value ? [value] : [])]);
              }} />
          ) : feedback?.breakdown ? null : groups ? (
            <div className={question.format === 'medication'
              ? 'grid gap-4 md:grid-cols-2' : 'grid gap-3 lg:grid-cols-3'}>
              {groups.map(group => {
                const groupIds = group.choices.map(choice => choice.id);
                const chosen = selected.filter(id => groupIds.includes(id));
                return (
                  <fieldset key={group.id} className="min-w-0 rounded-lg border border-border p-3"
                    disabled={isLocked || isSaving || attempt.isPaused}>
                    <legend className="px-1 font-bold">{group.label}</legend>
                    <p className="text-sm text-ward-muted">{question.format === 'medication'
                      ? 'Choose one answer.' : `Choose ${group.selectionCount}.`}</p>
                    {group.choices.map(choice => (
                      <label key={choice.id} className="choice"
                        data-outcome={choiceOutcome(choice.id)}>
                        <input name={group.id} type={group.selectionCount === 1 ? 'radio' : 'checkbox'}
                          checked={selected.includes(choice.id)}
                          disabled={group.selectionCount > 1 && chosen.length >= group.selectionCount
                            && !selected.includes(choice.id)}
                          onChange={event => {
                            handleSelection();
                            const checked = event.target.checked;
                            setChoices(current => group.selectionCount === 1
                              ? [...current.filter(id => !groupIds.includes(id)), choice.id]
                              : checked ? [...current, choice.id]
                                : current.filter(id => id !== choice.id));
                          }} />
                        <span className="choice-key" aria-hidden="true" />
                        <span>{choice.text}</span>
                      </label>
                    ))}
                  </fieldset>
                );
              })}
            </div>
          ) : (
            <fieldset aria-labelledby="ward-question" disabled={isLocked || attempt.isPaused}>
              {question.choices.map(choice => (
                <label key={choice.id} className="choice" data-outcome={choiceOutcome(choice.id)}>
                  <input type={allowsMultiple ? 'checkbox' : 'radio'} name="ward-choice"
                    aria-disabled={isSaving || undefined}
                    checked={selected.includes(choice.id)}
                    onChange={event => {
                      if (isSaving) return;
                      handleSelection();
                      const checked = event.target.checked;
                      setChoices(current => {
                        if (!allowsMultiple) return [choice.id];
                        return checked ? [...current, choice.id]
                          : current.filter(id => id !== choice.id);
                      });
                    }} />
                  <span className="choice-key" aria-hidden="true" />
                  <span>
                    {choice.text}
                    {feedback?.correctChoiceIds.includes(choice.id) && (
                      <small className="correct-label">Correct choice</small>
                    )}
                    {feedback?.choiceIds.includes(choice.id)
                      && !feedback.correctChoiceIds.includes(choice.id) && (
                      <small className="incorrect-label">Incorrect choice</small>
                    )}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {!isLocked && (
            <Button className="min-h-11" disabled={!canSubmit || attempt.isPaused} aria-disabled={isSaving}>
              {isSaving ? 'Saving answer…' : isShort ? 'Review response' : 'Check answer'}
            </Button>
          )}
        </form>
        {isSubmitted && (
          <section className="mt-4 rounded-lg bg-muted p-4" aria-labelledby="case-saved">
            <h3 ref={submittedRef} id="case-saved" tabIndex={-1}>Response saved</h3>
            <p>Your answer is locked. Explanations and points unlock after the complete case.</p>
            <Button className="min-h-11" onClick={onNext} disabled={isSaving}>Continue case</Button>
          </section>
        )}
        {feedback && !isShort && (
          <QuizReward isFresh={isFresh} streak={attempt.correctStreak}
            points={attempt.caseReview
              ? attempt.caseReview.reduce((sum, item) => sum + item.feedback.score
                + (item.feedback.speedPoints ?? 0), 0)
              : feedback.score + (feedback.speedPoints ?? 0)} />
        )}
        {attempt.caseReview ? (
          <QuizCaseReview items={attempt.caseReview} headingRef={feedbackRef} onNext={onNext}
            isSaving={isSaving} isLast={attempt.cursor + 1 === attempt.questionCount} />
        ) : feedback && (
          <section className="feedback" aria-labelledby="ward-feedback"
            data-result={isShort || feedback.score === 100 ? 'correct' : 'incorrect'}>
            <h3 id="ward-feedback" ref={feedbackRef} tabIndex={-1}>
              {feedback.previousGrade ? `Saved grade · ${feedback.score}%` : isShort
                ? 'Compare your response' : feedback.score === 100 ? 'Correct'
                  : feedback.score > 0 ? 'Partial credit' : 'Not quite'}
            </h3>
            {isShort ? <p>Use the rationale and rubric to check your own work.</p> : (
              <p>{feedback.score === 100 ? 'Clinical radar online.' : 'Every shift is practice.'}</p>
            )}
            {!isShort && feedback.score > 0 && feedback.score < 100 && (
              <p className="font-bold">{feedback.score}% credit</p>
            )}
            {isShort ? (isSample ? <p>{feedback.rationale}</p> : (
              <RationaleHighlights text={feedback.rationale} quizId={attempt.quizId}
                questionId={question.id} />
            )) : (
              <ExplanationSequence question={question} feedback={feedback}
                rationale={isSample ? <p>{feedback.rationale}</p> : (
                  <RationaleHighlights text={feedback.rationale} quizId={attempt.quizId}
                    questionId={question.id} />
                )} />
            )}
            {feedback.previousGrade ? (
              <ul className="list-disc pl-5">
                {feedback.previousGrade.map((grade, index) => (
                  <li key={index}>
                    <strong>{grade.criterion}</strong> · {grade.earned} of {grade.weight} points
                    <p>{grade.explanation}</p>
                  </li>
                ))}
              </ul>
            ) : isShort && feedback.rubric.length > 0 && (
              <ul className="list-disc pl-5">
                {feedback.rubric.map((grade, index) => (
                  <li key={index}>
                    <strong>{grade.criterion}</strong>
                  </li>
                ))}
              </ul>
            )}
            <p><strong>Test-taking tip</strong> {feedback.tip}</p>
            {isSample ? feedback.citations.map(citation => (
              <p key={citation.position} className="text-ward-muted">
                {citation.sourceTitle} · {citation.label}
              </p>
            )) : <QuizCitations citations={feedback.citations} />}
            <Button className="min-h-11" onClick={onNext} disabled={isSaving}>
              {attempt.cursor + 1 === attempt.questionCount ? 'See results' : 'Next question'}
            </Button>
          </section>
        )}
      </section>
    </>
  );
}
