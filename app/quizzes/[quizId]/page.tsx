import { notFound } from 'next/navigation';
import { cache } from 'react';
import { z } from 'zod';
import { QuizFocusProvider, QuizSecondary } from '@/app/components/quiz-focus';
import { Badge } from '@/app/components/ui/badge';
import { privateMetadata } from '@/app/site-metadata';
import { publicQuizSchema } from '@/lib/quiz-publication';
import { createSupabase } from '@/lib/server/supabase';
import { QuizComments } from './quiz-comments';
import { ReportContent } from '@/app/components/report-content';
import { QuizLikes } from './quiz-likes';
import { PublicPlay } from './public-play';

export const dynamic = 'force-dynamic';

const readPublicQuiz = cache(async (id: string) => {
  const identity = z.uuid().safeParse(id);
  if (!identity.success) return null;
  const supabase = await createSupabase();
  if (!supabase) throw new Error('Could not load the published quiz.');
  const { data, error } = await supabase.rpc('read_public_quiz', { target_quiz: identity.data });
  if (error) throw new Error('Could not load the published quiz.');
  if (data === null) return null;
  return publicQuizSchema.parse(data);
});

type TPublicQuizPage = PageProps<'/quizzes/[quizId]'>;

export async function generateMetadata({ params }: TPublicQuizPage) {
  const quiz = await readPublicQuiz((await params).quizId);
  return privateMetadata(
    quiz?.title ?? 'Quiz unavailable',
    quiz?.description || 'View a published practice quiz on Ward Rounds.',
  );
}

export default async function PublicQuizPage({ params }: TPublicQuizPage) {
  const quiz = await readPublicQuiz((await params).quizId);
  if (!quiz) notFound();

  return (
    <QuizFocusProvider exitHref="/discover" exitLabel="Exit quiz">
      <main className="practice" id="main">
        <QuizSecondary>
          <section
            className="rounded-xl border border-ward-line bg-card p-4 sm:p-6"
            aria-labelledby="public-quiz-title"
          >
            <div className="mb-3 flex flex-wrap gap-2">
              <Badge variant="secondary" className="capitalize">
                {quiz.difficulty}
              </Badge>
              <Badge variant="outline">
                {quiz.questionCount} {quiz.questionCount === 1 ? 'question' : 'questions'}
              </Badge>
            </div>
            <h1 id="public-quiz-title" className="wrap-anywhere">
              {quiz.title}
            </h1>
            <p className="wrap-anywhere text-ward-muted">By {quiz.displayName}</p>
            {quiz.description && (
              <p className="wrap-anywhere whitespace-pre-wrap">{quiz.description}</p>
            )}
            {quiz.topic && (
              <p className="wrap-anywhere">
                <strong>Topic</strong> {quiz.topic}
              </p>
            )}
            {!!quiz.tags.length && (
              <ul aria-label="Quiz tags" className="mb-0 flex list-none flex-wrap gap-2 p-0">
                {quiz.tags.map((tag, index) => (
                  <li key={index}>
                    <Badge>{tag}</Badge>
                  </li>
                ))}
              </ul>
            )}
            <QuizLikes quizId={(await params).quizId} />
            <ReportContent quizId={(await params).quizId} />
          </section>
        </QuizSecondary>
        <PublicPlay quizId={(await params).quizId} title={quiz.title} />
        <QuizSecondary>
          <QuizComments quizId={(await params).quizId} />
        </QuizSecondary>
      </main>
    </QuizFocusProvider>
  );
}
