'use client';

import { useEffect, useRef } from 'react';
import { RationaleHighlights } from '@/app/components/rationale-highlights';
import QuizCitations from '@/app/components/quiz-citations';
import { Badge } from '@/app/components/ui/badge';
import { isGroupedQuestion, responseGroups, type IGeneratedQuiz } from '@/lib/quiz-contract';

export function QuizPreview({ quiz, quizId, sourceTitles }: {
  quiz: IGeneratedQuiz;
  quizId: string;
  sourceTitles: ReadonlyMap<string, string>;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const sourceOrder = [...new Set(quiz.questions.map(question => question.citations[0]?.sourceId))];
  const questions = quiz.formatVersion === 2 ? quiz.questions : quiz.questions.toSorted((left, right) => {
    const first = left.citations[0];
    const second = right.citations[0];
    return sourceOrder.indexOf(first?.sourceId) - sourceOrder.indexOf(second?.sourceId)
      || (first?.position ?? 0) - (second?.position ?? 0);
  });

  return (
    <section className="mt-6 border-t border-ward-line pt-5" aria-labelledby="quiz-preview-heading">
      <h3 id="quiz-preview-heading" tabIndex={-1} ref={heading}>{quiz.title}</h3>
      <Badge variant="secondary" className="mb-3">{quiz.questions.length} sourced practice questions</Badge>
      {quiz.coverageNotes?.map(note => (
        <p key={note} className="text-ward-muted">{note}</p>
      ))}
      {quiz.questions.length === 0 && (
        <p>The selected sources did not support enough detail for a practice question.</p>
      )}
      {quiz.objectives.length > 0 && (
        <section className="mb-5" aria-labelledby="coverage-heading">
          <h4 className="mb-2" id="coverage-heading">Objective coverage</h4>
          <ul className="m-0 grid list-none gap-2 p-0">
            {quiz.objectives.map((objective, index) => (
              <li className="rounded-md bg-ward-mint px-3 py-2" key={index}>
                <strong>{objective.status === 'covered' ? 'Covered' : 'Coverage gap'}</strong>
                {' · '}{objective.title}
                <div className="text-ward-muted">{objective.detail}</div>
                {!!objective.questionIds.length && (
                  <div className="flex flex-wrap gap-2">
                    {questions.map((question, index) => objective.questionIds.includes(
                      question.id,
                    ) && (
                      <a key={question.id} href={`#quiz-${question.id}`}
                        className="text-ward-teal underline underline-offset-2">
                        Question {index + 1}
                      </a>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {quiz.sourceIssues.length > 0 && (
        <section className="mb-5" aria-labelledby="source-issues-heading">
          <h4 id="source-issues-heading">Sources to review</h4>
          <QuizCitations sourceTitles={sourceTitles} citations={quiz.sourceIssues.map(issue => issue.citation)} />
        </section>
      )}
      <h4 className="mb-2">{quiz.formatVersion === 2 ? 'Practice questions' : 'Questions in source order'}</h4>
      <ol className="mb-5 list-decimal space-y-2 pl-6">
        {questions.map(question => (
          <li id={`quiz-${question.id}`} key={question.id} tabIndex={-1}
            className="rounded-md border border-ward-line px-3">
            <details>
              <summary className="min-h-11 cursor-pointer py-2 font-bold">
                {question.prompt}
              </summary>
              <p className="text-ward-muted">{question.topic} · {question.skill}</p>
              {question.originalPrompt && question.originalPrompt !== question.prompt && (
                <p><strong>Instructor wording</strong> {question.originalPrompt}</p>
              )}
              {question.caseStudy && (
                <p><strong>{question.caseStudy.title}</strong> · Item {question.caseStudy.position}</p>
              )}
              {isGroupedQuestion(question) && (
                <ul className="list-disc pl-5">
                  {responseGroups(question).map(group => (
                    <li key={group.id}><strong>{group.label}</strong>{' '}
                      {group.choices.filter(choice => question.correctChoiceIds.includes(choice.id))
                        .map(choice => choice.text).join(', ')}
                    </li>
                  ))}
                </ul>
              )}
              {question.choices.length > 0 && (
                <ul className="list-disc pl-5">
                  {question.choices.map(choice => (
                    <li key={choice.id}>
                      {choice.text}
                      {question.correctChoiceIds.includes(choice.id) && <strong> · Correct</strong>}
                    </li>
                  ))}
                </ul>
              )}
              {question.rubric.length > 0 && (
                <ul className="list-disc pl-5">
                  {question.rubric.map(item => (
                    <li key={item.criterion}>{item.criterion} ({item.weight}%)</li>
                  ))}
                </ul>
              )}
              <RationaleHighlights text={question.rationale} questionId={question.id} quizId={quizId} />
              <p><strong>Test-taking tip</strong> {question.tip}</p>
              <QuizCitations sourceTitles={sourceTitles} citations={question.citations} />
            </details>
          </li>
        ))}
      </ol>
      {quiz.supplemental.length > 0 && (
        <section aria-labelledby="supplement-heading">
          <h4 id="supplement-heading">Additional study material</h4>
          {quiz.supplemental.map((item, index) => (
            <div key={index}>
              <p><strong>{item.title}</strong> {item.detail}</p>
              <QuizCitations sourceTitles={sourceTitles} citations={item.citations} />
            </div>
          ))}
        </section>
      )}
    </section>
  );
}
