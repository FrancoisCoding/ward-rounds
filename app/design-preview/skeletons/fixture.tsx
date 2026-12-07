'use client';

import dynamic from 'next/dynamic';
import { Sidebar, SidebarProvider } from '@/app/components/ui/sidebar';
import { CapturedOverviewLoading } from '@/app/components/loading/captured-overview';
import { StudyOverviewView } from '@/app/study/overview-view';
import type { TStudyOverview } from '@/lib/study-overview';
import type { IStudyPlan } from '@/lib/study-plan';

const Skeleton = dynamic(() => import('boneyard-js/react').then((module) => module.Skeleton), {
  ssr: false,
});

const setId = '10000000-0000-4000-8000-000000000001';
const overview: TStudyOverview = {
  hasMaterials: true,
  resume: {
    id: setId,
    quizId: setId,
    title: 'Example practice quiz',
    answeredQuestions: 2,
    questionCount: 8,
    revision: 0,
    startedAt: '2026-01-01T12:00:00Z',
  },
  dueDecks: [{ id: setId, title: 'Example vocabulary deck', due: 4 }],
  readyQuiz: null,
  recent: (['quiz', 'vocabulary', 'source'] as const).map((kind) => ({
    id: setId,
    title: 'Example saved study work',
    kind,
    createdAt: '2026-01-01T12:00:00Z',
  })),
};
const plan: IStudyPlan = {
  title: 'Example study plan',
  examDate: null,
  topics: [],
  skills: [],
  tasks: [1, 2].map((position) => ({
    title: 'Review example topic ' + position,
    description: 'Practice the concepts from your selected material.',
    quizId: setId,
    date: null,
  })),
};

/** Mount the real overview presentation with local synthetic data and no study controllers. */
export function SkeletonFixture({
  isCollapsed,
  isLoading,
}: {
  isCollapsed: boolean;
  isLoading: boolean;
}) {
  return (
    <SidebarProvider data-application-shell defaultOpen={!isCollapsed}>
      <Sidebar collapsible="icon" />
      <div className="min-w-0 flex-1">
        <main id="main" className="library-shell">
          {isLoading ? (
            <CapturedOverviewLoading label="Loading saved study work" />
          ) : (
            <Skeleton
              name={'study-overview-' + (isCollapsed ? 'collapsed' : 'expanded')}
              loading={false}
            >
              <div data-capture-content>
                <StudyOverviewView setId={setId} data={overview} plan={plan} />
              </div>
            </Skeleton>
          )}
        </main>
      </div>
    </SidebarProvider>
  );
}
