'use client';

import { ContentLoading } from '@/app/components/content-loading';

import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/app/components/ui/badge';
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
      <Link href={`/study?setId=${setId}`} className="toplink">Back to study set</Link>
      {details.isPending && <ContentLoading label="Opening quiz" />}
      {!details.data && details.error && <div className="min-h-[65svh]">
        <p role="alert">{details.error.message}</p>
        <Button variant="outline" onClick={() => details.refetch()}>Reload quiz</Button>
      </div>}
      {details.data && (
        <>
          <h1 ref={heading} tabIndex={-1} className="break-words">{details.data.quiz.title}</h1>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {details.data.moderationHold && <Badge variant="outline">Moderation hold</Badge>}
            <Badge variant="secondary">{details.data.publication ? 'Public' : 'Private'}</Badge>
            <Badge variant="outline" className="capitalize">{details.data.difficulty}</Badge>
            <span className="text-sm text-muted-foreground">Revision {details.data.revision + 1}</span>
          </div>
          {(details.data.quiz.author || details.data.publication?.displayName) && (
            <p className="break-words text-sm text-muted-foreground">
              By {details.data.quiz.author || details.data.publication?.displayName}
            </p>
          )}
          {details.data.quiz.description && (
            <p className="whitespace-pre-wrap break-words">{details.data.quiz.description}</p>
          )}
          {details.data.quiz.topic && <p><strong>Topic</strong> {details.data.quiz.topic}</p>}
          {Boolean(details.data.quiz.tags?.length) && (
            <ul className="mb-4 flex list-none flex-wrap gap-2 p-0" aria-label="Quiz tags">
              {details.data.quiz.tags?.map(tag => <li key={tag}><Badge>{tag}</Badge></li>)}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <Button asChild className="min-h-11"><Link href={soloUrl(quizId)}>Play wards</Link></Button>
            <Button type="button" ref={edit} variant="outline" className="min-h-11"
              aria-expanded={isEditing} aria-controls={isEditing ? 'quiz-details-editor' : undefined}
              disabled={editingQuestionId !== null}
              onClick={() => setEditing(true)}>Edit quiz details</Button>
            {!isEditing && editingQuestionId === null && (
              <Button asChild variant="outline" className="min-h-11">
                <Link href={ownerQuizUrl(setId, quizId) + '/publication'}>
                  {details.data.publication ? 'Manage publication' : 'Preview for publication'}
                </Link>
              </Button>
            )}
          </div>
          {isEditing && (
            <Card className="mt-4">
              <CardContent>
                <QuizDetailsEditor details={details.data} endpoint={endpoint} queryKey={key}
                  onClose={finishEditing} onLoadLatest={loadLatest} />
              </CardContent>
            </Card>
          )}
          <QuizPreview quiz={details.data.quiz} quizId={quizId}
            sourceTitles={new Map(details.data.sources.map(source => [source.id, source.title]))}
            renderQuestionAction={question => (
              <>
                <Button type="button" variant="outline" size="sm" className="mb-3 min-h-11"
                  aria-expanded={editingQuestionId === question.id}
                  disabled={isEditing || (editingQuestionId !== null && editingQuestionId !== question.id)}
                  onClick={event => {
                    questionEdit.current = event.currentTarget;
                    setEditingQuestionId(question.id);
                  }}>Edit question</Button>
                {editingQuestionId === question.id && details.data && (
                  <QuizQuestionEditor question={question} revision={details.data.revision}
                    queryKey={key} endpoint={endpoint} onLoadLatest={loadLatest}
                    onClose={finishQuestionEditing} />
                )}
              </>
            )} />
        </>
      )}
    </>
  );
}

/** Load the private quiz, its sources, and the revision currently available to edit. */
export function OwnerQuizWorkspace(props: IOwnerQuizProps) {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}><QuizDetails {...props} /></QueryClientProvider>;
}
