'use client';

import { useState } from 'react';
import { isGroupedQuestion } from '@/lib/quiz-contract';
import { parseClozePrompt } from '@/lib/cloze-prompt';
import type { IAttemptView, TCompletedReviewItem } from '@/lib/ward-contract';
import { Badge } from './ui/badge';
import { AnswerBreakdown } from './answer-breakdown';
import { PartialCredit } from './partial-credit';
import QuizCitations from './quiz-citations';
import { RationaleHighlights } from './rationale-highlights';

type TReferenceMode = 'private' | 'public' | 'sample';
interface IAnswerReviewProps {
  items: IAttemptView['completedReview'];
  questionCount: number;
  legacyItems?: IAttemptView['partialCredit'];
  referenceMode: TReferenceMode;
  quizId?: string;
}
interface IReviewEntryProps {
  item: TCompletedReviewItem;
  referenceMode: TReferenceMode;
  quizId?: string;
}

function ReviewEntry({ item, referenceMode, quizId }: IReviewEntryProps) {
  const [hasOpened, setOpened] = useState(false);
  const { question, feedback } = item;
  const isSelfReview =
    feedback.isReview || (question.format === 'short_response' && !feedback.previousGrade);
  const outcome = isSelfReview
    ? 'Self-review'
    : feedback.previousGrade
      ? 'Saved grade'
      : feedback.score === 100
        ? 'Correct'
        : feedback.score > 0
          ? 'Partially correct'
          : 'Incorrect';
  const prompt =
    question.format === 'cloze'
      ? parseClozePrompt(question.prompt, question.blanks)
          .parts.map((part) =>
            part.type === 'text' ? part.text : '[Blank ' + (part.index + 1) + ']',
          )
          .join('')
      : question.prompt;
  const selected = question.choices.filter((choice) => feedback.choiceIds.includes(choice.id));
  const correct = question.choices.filter((choice) =>
    feedback.correctChoiceIds.includes(choice.id),
  );
  return (
    <li className="min-w-0">
      <details
        className="rounded-lg border border-border bg-card px-4"
        onToggle={(event) => {
          if (event.currentTarget.open) setOpened(true);
        }}
      >
        <summary className="min-h-11 cursor-pointer py-4 text-sm [overflow-wrap:anywhere]">
          <strong>Question {item.position}</strong>
          {' · '}
          {prompt}{' '}
          <Badge variant="outline">
            {outcome}
            {!isSelfReview && ' · ' + feedback.score + '%'}
          </Badge>
        </summary>
        {hasOpened && (
          <div className="grid min-w-0 gap-4 pb-4 text-sm [overflow-wrap:anywhere]">
            {question.caseStudy && (
              <aside
                aria-label={'Patient chart for question ' + item.position}
                className="rounded-lg bg-ward-mint p-3"
              >
                <p className="mt-0 font-semibold">{question.caseStudy.title}</p>
                <p>
                  <strong>Assessment:</strong> {question.caseStudy.assessment}
                </p>
                <p>
                  <strong>Nursing notes:</strong> {question.caseStudy.notes}
                </p>
                {question.caseUpdates?.map((update, index) => (
                  <p key={index}>
                    <strong>Chart update:</strong> {update}
                  </p>
                ))}
              </aside>
            )}
            {question.format === 'medication' && <p className="m-0 font-semibold">
              Medication: {question.medication.name}
            </p>}
            {question.format === 'bow_tie' && (
              <div>
                <p>
                  <strong>Patient assessment:</strong> {question.bowTie.assessment}
                </p>
                <p>
                  <strong>Nursing notes:</strong> {question.bowTie.notes}
                </p>
              </div>
            )}
            {question.format === 'short_response' ? (
              <>
                <div>
                  <h4 className="mb-2 mt-0 text-sm">Your response</h4>
                  <p className="m-0 whitespace-pre-wrap">
                    {feedback.response || 'No saved response is available.'}
                  </p>
                </div>
                {feedback.previousGrade ? (
                  <div>
                    <h4 className="mb-2 mt-0 text-sm">Saved grading rubric</h4>
                    <ul className="m-0 list-disc pl-5">
                      {feedback.previousGrade.map((grade, index) => (
                        <li key={index}>
                          <strong>{grade.criterion}</strong> · {grade.earned} of {grade.weight}{' '}
                          points
                          <p>{grade.explanation}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div>
                    <h4 className="mb-2 mt-0 text-sm">Self-review criteria</h4>
                    <p className="mt-0">
                      Compare your response with the rationale and criteria. This response was not
                      automatically graded.
                    </p>
                    <ul className="m-0 list-disc pl-5">
                      {feedback.rubric.map((criterion, index) => (
                        <li key={index}>{criterion.criterion}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : isGroupedQuestion(question) ? (
              feedback.breakdown ? (
                <AnswerBreakdown breakdown={feedback.breakdown} />
              ) : (
                <p>Saved answer details are unavailable for this question.</p>
              )
            ) : (
              <>
                <dl className="m-0 grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="font-semibold">Your answer</dt>
                    <dd className="m-0">
                      {selected.length ? (
                        <ul className="m-0 list-disc pl-5">
                          {selected.map((choice) => (
                            <li key={choice.id}>{choice.text}</li>
                          ))}
                        </ul>
                      ) : (
                        'No saved selection is available.'
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Correct answer</dt>
                    <dd className="m-0">
                      {correct.length ? (
                        <ul className="m-0 list-disc pl-5">
                          {correct.map((choice) => (
                            <li key={choice.id}>{choice.text}</li>
                          ))}
                        </ul>
                      ) : (
                        'The original answer key is unavailable.'
                      )}
                    </dd>
                  </div>
                </dl>
                {feedback.breakdown && <AnswerBreakdown breakdown={feedback.breakdown} />}
              </>
            )}
            <div>
              <h4 className="mb-2 mt-0 text-sm">Rationale</h4>
              {referenceMode === 'private' && quizId ? (
                <RationaleHighlights
                  text={feedback.rationale}
                  quizId={quizId}
                  questionId={question.id}
                />
              ) : (
                <p className="m-0">{feedback.rationale}</p>
              )}
            </div>
            <p className="m-0">
              <strong>Study tip:</strong> {feedback.tip}
            </p>
            {referenceMode === 'private' && feedback.citations.length > 0 && (
              <div>
                <h4 className="mb-2 mt-0 text-sm">References</h4>
                <QuizCitations citations={feedback.citations} />
              </div>
            )}
            {referenceMode === 'sample' && feedback.citations.length > 0 && (
              <div>
                <h4 className="mb-2 mt-0 text-sm">References</h4>
                <ul className="m-0 list-disc pl-5">
                  {feedback.citations.map((citation, index) => (
                    <li key={index}>
                      {citation.sourceTitle} · {citation.label}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </details>
    </li>
  );
}

/** Review every saved answer after completion without interpreting a partial list as the full run. */
export function AnswerReview({
  items,
  questionCount,
  legacyItems,
  referenceMode,
  quizId,
}: IAnswerReviewProps) {
  return (
    <section aria-labelledby="answer-review-heading" className="my-5 min-w-0">
      <h3 id="answer-review-heading" className="mb-2">
        Answer review
      </h3>
      {items ? (
        <>
          <p className="mt-0 text-sm text-muted-foreground">
            {items.length} of {questionCount} questions available. Select a question to review your
            saved answer.
          </p>
          {items.length !== questionCount && (
            <p className="text-sm">
              Some saved answers are not available for review. No missing answers or grades have
              been recreated.
            </p>
          )}
          <ol className="m-0 grid list-none gap-3 p-0">
            {items.map((item) => (
              <ReviewEntry
                key={item.question.id}
                item={item}
                referenceMode={referenceMode}
                quizId={quizId}
              />
            ))}
          </ol>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Complete answer review is unavailable in this response. Reload this page to request the
            saved review.
          </p>
          <PartialCredit items={legacyItems} />
        </>
      )}
    </section>
  );
}
