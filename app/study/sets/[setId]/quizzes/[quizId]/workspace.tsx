'use client';

import { CapturedOwnerQuizLoading } from '@/app/components/loading/captured-owner-quiz';
import { OwnerQuizView } from './owner-quiz-view';

import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent } from '@/app/components/ui/card';
import { QuizPreview } from '@/app/study/quiz-preview';
import { send } from '@/app/study/requests';
import { ownerQuizSchema, ownerQuizUrl } from '@/lib/quiz-detail';
import { soloUrl } from '@/lib/solo-url';
import { QuizDetailsEditor } from './details-editor';
import { QuizQuestionEditor } from './question-editor';

interface IOwnerQuizProps {
  setId: string;
  quizId: string;
}

function QuizDetails({ setId, quizId }: IOwnerQuizProps) {
  const [isEditing, setEditing] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const questionEdit = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const edit = useRef<HTMLButtonElement>(null);
  const endpoint = `/api/study-sets/${setId}/quizzes/${quizId}`;
  const key = ['owner-quiz', setId, quizId];
  const details = useQuery({
    queryKey: key,
    queryFn: () => send(endpoint, ownerQuizSchema),
    refetchOnWindowFocus: false,
    retry: false,
  });

  const isReady = Boolean(details.data);
  useEffect(() => {
    if (isReady) heading.current?.focus();
  }, [isReady]);

  function finishEditing() {
    setEditing(false);
    requestAnimationFrame(() => edit.current?.focus());
  }

  function finishQuestionEditing() {
    setEditingQuestionId(null);
    requestAnimationFrame(() => questionEdit.current?.focus());
  }

  async function loadLatest() {
    const result = await details.refetch();
    return result.isSuccess ? result.data : null;
  }

  return (
    <>
      {details.isPending && <CapturedOwnerQuizLoading part="details" label="Opening quiz" />}
      {!details.data && details.error && (
        <div className="min-h-[65svh]">
          <Link href={`/study?setId=${setId}`} className="toplink">
            Back to study set
          </Link>
          <p role="alert">{details.error.message}</p>
          <Button variant="outline" onClick={() => details.refetch()}>
            Reload quiz
          </Button>
        </div>
      )}
      {details.data && (
        <>
          <OwnerQuizView
            setId={setId}
            details={details.data}
            headingRef={heading}
            actions={
              <div className="flex flex-wrap gap-2">
                <Button asChild className="min-h-11">
                  <Link href={soloUrl(quizId)}>Play wards</Link>
                </Button>
                <Button
                  type="button"
                  ref={edit}
                  variant="outline"
                  className="min-h-11"
                  aria-expanded={isEditing}
                  aria-controls={isEditing ? 'quiz-details-editor' : undefined}
                  disabled={editingQuestionId !== null}
                  onClick={() => setEditing(true)}
                >
                  Edit quiz details
                </Button>
                {!isEditing && editingQuestionId === null && (
                  <Button asChild variant="outline" className="min-h-11">
                    <Link href={ownerQuizUrl(setId, quizId) + '/publication'}>
                      {details.data.publication ? 'Manage publication' : 'Preview for publication'}
                    </Link>
                  </Button>
                )}
              </div>
            }
          >
            {isEditing && (
              <Card className="mt-4">
                <CardContent>
                  <QuizDetailsEditor
                    details={details.data}
                    endpoint={endpoint}
                    queryKey={key}
                    onClose={finishEditing}
                    onLoadLatest={loadLatest}
                  />
                </CardContent>
              </Card>
            )}
            <QuizPreview
              quiz={details.data.quiz}
              quizId={quizId}
              sourceTitles={
                new Map(details.data.sources.map((source) => [source.id, source.title]))
              }
              renderQuestionAction={(question) => (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mb-3 min-h-11"
                    aria-expanded={editingQuestionId === question.id}
                    disabled={
                      isEditing || (editingQuestionId !== null && editingQuestionId !== question.id)
                    }
                    onClick={(event) => {
                      questionEdit.current = event.currentTarget;
                      setEditingQuestionId(question.id);
                    }}
                  >
                    Edit question
                  </Button>
                  {editingQuestionId === question.id && details.data && (
                    <QuizQuestionEditor
                      question={question}
                      revision={details.data.revision}
                      queryKey={key}
                      endpoint={endpoint}
                      onLoadLatest={loadLatest}
                      onClose={finishQuestionEditing}
                    />
                  )}
                </>
              )}
            />
          </OwnerQuizView>
        </>
      )}
    </>
  );
}

/** Load the private quiz, its sources, and the revision currently available to edit. */
export function OwnerQuizWorkspace(props: IOwnerQuizProps) {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <QuizDetails {...props} />
    </QueryClientProvider>
  );
}
