'use client';

import { Button } from '@/app/components/ui/button';
import { Card, CardContent } from '@/app/components/ui/card';
import { Progress } from '@/app/components/ui/progress';
import { Textarea } from '@/app/components/ui/textarea';
import { Trophy } from 'lucide-react';

import { useRef, useState } from 'react';
import { matchesSampleResponse, sampleQuestions } from './questions';

export default function SampleQuiz() {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [response, setResponse] = useState('');
  const [scores, setScores] = useState<boolean[]>([]);
  const [replayCount, setReplayCount] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const question = sampleQuestions[questionIndex];
  const hasSubmitted = scores.length > questionIndex;
  const isCorrect = scores[questionIndex];
  const options = question
    ? [...question.options.slice(replayCount % (question.options.length || 1)),
        ...question.options.slice(0, replayCount % (question.options.length || 1))]
    : [];

  function focusHeading() {
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (hasSubmitted || !question) return;
    const correct = question.type === 'short'
      ? matchesSampleResponse(response)
      : question.options.every(option => selected.includes(option.id) === option.isCorrect);
    setScores(current => [...current, correct]);
    focusHeading();
  }

  function handleNext() {
    setQuestionIndex(current => current + 1);
    setSelected([]);
    setResponse('');
    focusHeading();
  }

  function handleReplay() {
    setReplayCount(current => current + 1);
    setQuestionIndex(0);
    setSelected([]);
    setResponse('');
    setScores([]);
    focusHeading();
  }

  if (!question) {
    const score = scores.filter(Boolean).length;
    return (
      <Card className="mt-5 border-primary/25 bg-ward-mint">
        <CardContent>
        <Trophy aria-hidden="true" className="mb-3 size-8 text-primary" />
        <h2 ref={headingRef} tabIndex={-1}>Ward results</h2>
        <p>You answered {score} of {sampleQuestions.length} questions correctly.</p>
        <Button className="min-h-11" onClick={handleReplay}>Replay round</Button>
        </CardContent>
      </Card>
    );
  }

  const hasAnswer = question.type === 'short' ? Boolean(response.trim()) : selected.length > 0;

  return (
    <section className="quiz-card">
      <div className="progress">
        <span>Question {questionIndex + 1} of {sampleQuestions.length}</span>
        <Progress aria-label="Round progress" max={sampleQuestions.length}
          value={questionIndex + Number(hasSubmitted)} />
      </div>
      <h2 ref={hasSubmitted ? undefined : headingRef} tabIndex={-1} id="prompt">
        {question.prompt}
      </h2>
      <form onSubmit={handleSubmit}>
        {question.type === 'short' ? (
          <label className="response">
            Your response
            <Textarea aria-describedby="prompt" value={response}
              readOnly={hasSubmitted} maxLength={600}
              onChange={event => setResponse(event.target.value)} rows={3} />
          </label>
        ) : (
          <fieldset aria-labelledby="prompt" disabled={hasSubmitted}>
            {options.map(option => (
              <label className="choice" key={option.id}>
                <input name="answer" type={question.type === 'single' ? 'radio' : 'checkbox'}
                  checked={selected.includes(option.id)}
                  onChange={event => {
                    const isChecked = event.target.checked;
                    setSelected(current => question.type === 'single' ? [option.id]
                      : isChecked ? [...current, option.id] : current.filter(
                          optionId => optionId !== option.id,
                        ));
                  }}
                />
                <span>{option.label}
                  {hasSubmitted && option.isCorrect && (
                    <small className="correct-label">Correct choice</small>
                  )}
                  {hasSubmitted && !option.isCorrect && selected.includes(option.id) && (
                    <small className="incorrect-label">Incorrect choice</small>
                  )}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {!hasSubmitted && (
          <Button className="min-h-11" type="submit" disabled={!hasAnswer}>Check answer</Button>
        )}
      </form>
      {hasSubmitted && (
        <section className="feedback" data-result={isCorrect ? 'correct' : 'incorrect'}>
          <h3 ref={headingRef} tabIndex={-1}>{isCorrect ? 'Correct' : 'Not quite'}</h3>
          <p>{isCorrect ? 'Your clinical radar is working.' : 'Even great nurses practice.'}</p>
          <p>{question.rationale}</p>
          <p><strong>Test-taking tip</strong> {question.tip}</p>
          <p className="source">{question.source}</p>
          <Button className="min-h-11" onClick={handleNext}>
            {questionIndex === sampleQuestions.length - 1 ? 'See results' : 'Next question'}
          </Button>
        </section>
      )}
    </section>
  );
}
