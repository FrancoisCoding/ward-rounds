import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { privateMetadata } from '@/app/site-metadata';
import { createSupabase } from '@/lib/server/supabase';
import { OwnerQuizWorkspace } from './workspace';

export const metadata = privateMetadata('Quiz details',
  'Review the questions and answers in a saved quiz and edit its details.');

export default async function OwnerQuizPage({ params }: PageProps<
  '/study/sets/[setId]/quizzes/[quizId]'
>) {
  const { setId, quizId } = await params;
  if (!z.uuid().safeParse(setId).success || !z.uuid().safeParse(quizId).success) notFound();
  const supabase = await createSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) redirect('/study');

  return (
    <>
      <main className="practice" id="main">
        <OwnerQuizWorkspace key={quizId} setId={setId} quizId={quizId} />
      </main>
    </>
  );
}
