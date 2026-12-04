import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { privateMetadata } from '@/app/site-metadata';
import { generatedQuizSchema } from '@/lib/quiz-contract';
import { ownerQuizUrl, quizRevisionSchema } from '@/lib/quiz-detail';
import { createPublicationPreview } from '@/lib/quiz-publication-preview';
import { publicQuizUrl, quizPublicationResultSchema } from '@/lib/quiz-publication';
import { createSupabase } from '@/lib/server/supabase';
import { PublicationControls } from './publication-controls';

export const metadata = privateMetadata('Publication preview',
  'Review the questions and explanations that a shared quiz would include.');

const quizIdentity = z.object({ setId: z.uuid(), quizId: z.uuid() });
const publicationSource = quizRevisionSchema.extend({ quiz: generatedQuizSchema, moderationHold: z.boolean().default(false) });

export default async function PublicationPreviewPage({ params }: PageProps<
  '/study/sets/[setId]/quizzes/[quizId]/publication'
>) {
  const identity = quizIdentity.safeParse(await params);
  if (!identity.success) notFound();
  const { setId, quizId } = identity.data;
  const supabase = await createSupabase();
  const user = supabase && (await supabase.auth.getUser()).data.user;
  if (!supabase || !user) redirect('/study');

  const { data: row, error } = await supabase.from('quiz_generation_jobs')
    .select('quiz,current_revision,moderation_hold').eq('study_set_id', setId).eq('id', quizId)
    .eq('owner_id', user.id).eq('status', 'completed').maybeSingle();
  if (error) throw new Error('Could not open the publication preview.');
  const saved = publicationSource.safeParse({ quiz: row?.quiz, revision: row?.current_revision,
    moderationHold: row?.moderation_hold });
  if (!saved.success) notFound();

  const status = await supabase.rpc('read_own_quiz_publication', {
    target_set: setId, target_quiz: quizId,
  });
  if (status.error) throw new Error('Could not load quiz visibility.');
  const { publication } = quizPublicationResultSchema.parse({ publication: status.data });
  const { title, description, topic, tags, questions } = createPublicationPreview(saved.data.quiz);
  const quizUrl = ownerQuizUrl(setId, quizId);

  return (
    <>
      <main className="practice" id="main">
        <Link href={quizUrl} className="toplink">Back to quiz</Link>
        <h1>Publication preview</h1>
        <div className="mb-4 rounded-lg border border-ward-line bg-ward-mint p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="outline">{publication ? 'Public' : 'Private'}</Badge>
            {publication && (
              <Link href={publicQuizUrl(quizId)} prefetch={false} className="toplink">
                Open public page
              </Link>
            )}
          </div>
          <p className="mb-0 mt-2">
            Review saved revision {saved.data.revision + 1} for patient-identifying information
            and material you need permission to share.
          </p>
          {publication && publication.privateRevision !== saved.data.revision && (
            <p className="mb-0 mt-2 text-sm">
              Revision {publication.privateRevision + 1} is currently public.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild variant="outline" className="min-h-11">
              <Link href={quizUrl}>Edit saved quiz</Link>
            </Button>
            <Button asChild variant="ghost" className="min-h-11">
              <a href="#publication-controls-heading">Go to sharing controls</a>
            </Button>
          </div>
        </div>
        <section aria-labelledby="preview-title"
          className="rounded-lg border border-ward-line bg-card p-3 sm:p-5">
          <h2 id="preview-title" className="break-words">{title}</h2>
          {description && <p className="whitespace-pre-wrap break-words">{description}</p>}
          {topic && <p className="break-words"><strong>Topic</strong> {topic}</p>}
          {!!tags.length && (
            <ul aria-label="Quiz tags" className="mb-3 flex list-none flex-wrap gap-2 p-0">
              {tags.map((tag, index) => <li key={index}><Badge>{tag}</Badge></li>)}
            </ul>
          )}
          <h3>Questions and feedback</h3>
          <ol className="mb-0 grid gap-2 pl-5">
            {questions.map((question, index) => (
              <li key={index} className="min-w-0 break-words">
                <details className="rounded-md border border-ward-line px-3">
                  <summary className="min-h-11 cursor-pointer py-2 font-semibold">
                    {question.prompt}
                  </summary>
                  {question.medicationName && (
                    <p><strong>Medication:</strong> {question.medicationName}</p>
                  )}
                  {[question.caseChart, question.bowTie].map((chart, index) => chart && (
                    <div key={index} className="mb-3 rounded-md bg-background p-3">
                      {chart.title && <p className="font-semibold">{chart.title}</p>}
                      <p><strong>Assessment</strong> {chart.assessment}</p>
                      <p className="m-0"><strong>Nursing notes</strong> {chart.notes}</p>
                      {chart.update && (
                        <p className="mb-0 mt-2"><strong>Chart update</strong> {chart.update}</p>
                      )}
                    </div>
                  ))}
                  {question.groups.map((group, index) => (
                    <div key={index} className="mb-3">
                      <strong>{group.label}</strong>
                      <ul className="list-disc pl-5">
                        {group.choices.map((choice, index) => (
                          <li key={index}>
                            {choice.text}{choice.isCorrect && <strong> · Correct</strong>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  {!!question.rubric.length && (
                    <ul className="list-disc pl-5">
                      {question.rubric.map((criterion, index) => <li key={index}>{criterion}</li>)}
                    </ul>
                  )}
                  <p><strong>Explanation</strong> {question.rationale}</p>
                  <p><strong>Test-taking tip</strong> {question.tip}</p>
                </details>
              </li>
            ))}
          </ol>
        </section>
        <PublicationControls key={`${saved.data.revision}:${publication?.id ?? 'private'}`}
          endpoint={`/api/study-sets/${setId}/quizzes/${quizId}/publication`}
          revision={saved.data.revision} publication={publication} author={saved.data.quiz.author} isOnHold={saved.data.moderationHold} />
      </main>
    </>
  );
}
