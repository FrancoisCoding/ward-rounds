import { Suspense } from 'react';
import { CapturedOwnerQuizLoading } from '@/app/components/loading/captured-owner-quiz';
import { PublicationPreviewView } from './publication-preview-view';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { privateMetadata } from '@/app/site-metadata';
import { generatedQuizSchema } from '@/lib/quiz-contract';
import { ownerQuizUrl, quizRevisionSchema } from '@/lib/quiz-detail';
import { createPublicationPreview } from '@/lib/quiz-publication-preview';
import { quizPublicationResultSchema } from '@/lib/quiz-publication';
import { createSupabase } from '@/lib/server/supabase';
import { PublicationControls } from './publication-controls';

export const metadata = privateMetadata(
  'Publication preview',
  'Review the questions and explanations that a shared quiz would include.',
);

const quizIdentity = z.object({ setId: z.uuid(), quizId: z.uuid() });
const publicationSource = quizRevisionSchema.extend({
  quiz: generatedQuizSchema,
  moderationHold: z.boolean().default(false),
});

export default async function PublicationPreviewPage({
  params,
}: PageProps<'/study/sets/[setId]/quizzes/[quizId]/publication'>) {
  const identity = quizIdentity.safeParse(await params);
  if (!identity.success) notFound();
  const { setId, quizId } = identity.data;
  const supabase = await createSupabase();
  const user = supabase && (await supabase.auth.getUser()).data.user;
  if (!supabase || !user) redirect('/study');

  return (
    <Suspense
      key={setId + ':' + quizId}
      fallback={
        <main id="main" className="practice">
          <CapturedOwnerQuizLoading part="publication" label="Loading publication preview" />
        </main>
      }
    >
      <PublicationContent supabase={supabase} userId={user.id} setId={setId} quizId={quizId} />
    </Suspense>
  );
}

async function PublicationContent({
  supabase,
  userId,
  setId,
  quizId,
}: {
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabase>>>;
  userId: string;
  setId: string;
  quizId: string;
}) {
  const { data: row, error } = await supabase
    .from('quiz_generation_jobs')
    .select('quiz,current_revision,moderation_hold')
    .eq('study_set_id', setId)
    .eq('id', quizId)
    .eq('owner_id', userId)
    .eq('status', 'completed')
    .maybeSingle();
  if (error) throw new Error('Could not open the publication preview.');
  const saved = publicationSource.safeParse({
    quiz: row?.quiz,
    revision: row?.current_revision,
    moderationHold: row?.moderation_hold,
  });
  if (!saved.success) notFound();

  const status = await supabase.rpc('read_own_quiz_publication', {
    target_set: setId,
    target_quiz: quizId,
  });
  if (status.error) throw new Error('Could not load quiz visibility.');
  const { publication } = quizPublicationResultSchema.parse({ publication: status.data });
  const preview = createPublicationPreview(saved.data.quiz);
  const quizUrl = ownerQuizUrl(setId, quizId);

  return (
    <>
      <main className="practice" id="main">
        <PublicationPreviewView
          preview={preview}
          revision={saved.data.revision}
          quizUrl={quizUrl}
          quizId={quizId}
          publication={publication}
          controls={
            <PublicationControls
              key={`${saved.data.revision}:${publication?.id ?? 'private'}`}
              endpoint={`/api/study-sets/${setId}/quizzes/${quizId}/publication`}
              revision={saved.data.revision}
              publication={publication}
              author={saved.data.quiz.author}
              isOnHold={saved.data.moderationHold}
            />
          }
        />
      </main>
    </>
  );
}
