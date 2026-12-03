import { z } from 'zod';
import { notFound } from 'next/navigation';
import { privateMetadata } from '@/app/site-metadata';
import { readPageSession } from '@/lib/server/page-session';
import { studyViewSchema } from '@/lib/study-navigation';
import StudyWorkspace from './workspace';

interface IStudySearchParams {
  auth?: string;
  setId?: string;
  view?: string;
  create?: string;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<IStudySearchParams>;
}) {
  const params = await searchParams;
  const view =
    studyViewSchema.safeParse(params.view).data ??
    (z.uuid().safeParse(params.setId).success ? 'materials' : 'overview');
  const titles = {
    overview: 'Study library',
    materials: 'Study materials',
    quizzes: 'Practice quizzes',
    vocabulary: 'Vocabulary',
    progress: 'Study progress',
  };
  const { user } = await readPageSession();
  return user
    ? privateMetadata(titles[view], 'Manage course sources and create practice quizzes.')
    : privateMetadata('Sign in', 'Sign in to save study materials, practice wards, and results.');
}

export default async function StudyPage({
  searchParams,
}: {
  searchParams: Promise<IStudySearchParams>;
}) {
  const { auth, setId, view, create } = await searchParams;
  const parsedSetId = z.uuid().safeParse(setId);
  if (setId !== undefined && !parsedSetId.success) notFound();
  const initialSetId = parsedSetId.data;
  return (
    <main id="main" className="library-shell">
      <StudyWorkspace
        hasGoogleError={auth === 'google_failed'}
        initialSetId={initialSetId}
        initialView={
          studyViewSchema.safeParse(view).data ?? (initialSetId ? 'materials' : 'overview')
        }
        isCreatingSet={create === '1'}
      />
    </main>
  );
}
