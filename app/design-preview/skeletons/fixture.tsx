'use client';

import dynamic from 'next/dynamic';
import { DiscoveryView, discoveryPageClassName } from '@/app/discover/discovery-view';
import { CapturedDiscoveryLoading } from '@/app/components/loading/captured-discovery';
import { discoveryFiltersSchema, type TDiscoveryQuiz } from '@/lib/quiz-discovery';
import { StudyPlanView } from '@/app/study/sets/[setId]/plan/study-plan-view';
import { ProgressHistoryView, HistoryResults } from '@/app/study/progress-history-view';
import HistoryCharts from '@/app/study/history-charts';
import { CapturedProgressLoading } from '@/app/components/loading/captured-progress';
import type { TProgressHistory, THistoryCohort } from '@/lib/progress-history';
import { OwnerQuizView } from '@/app/study/sets/[setId]/quizzes/[quizId]/owner-quiz-view';
import { PublicationPreviewView } from '@/app/study/sets/[setId]/quizzes/[quizId]/publication/publication-preview-view';
import { PublicationForm } from '@/app/study/sets/[setId]/quizzes/[quizId]/publication/publication-form';
import { QuizPreviewView } from '@/app/study/quiz-preview-view';
import { CapturedOwnerQuizLoading } from '@/app/components/loading/captured-owner-quiz';
import { createPublicationPreview } from '@/lib/quiz-publication-preview';
import type { IGeneratedQuiz } from '@/lib/quiz-contract';
import { SourceReviewView } from '@/app/study/sources/[sourceId]/source-review-view';
import { CapturedSourceLoading } from '@/app/components/loading/captured-source';
import { Sidebar, SidebarProvider } from '@/app/components/ui/sidebar';
import { CapturedOverviewLoading } from '@/app/components/loading/captured-overview';
import { StudyOverviewView } from '@/app/study/overview-view';
import type { TStudyOverview } from '@/lib/study-overview';
import type { IStudyPlan } from '@/lib/study-plan';

import {
  MaterialsFrame,
  MaterialRow,
  MaterialSelectionCount,
  StudySetOverview,
} from '@/app/study/materials-view';
import { CapturedMaterialsLoading } from '@/app/components/loading/captured-materials';
import type { IStudySource } from '@/lib/study-contract';
import { Plus } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import {
  SelectedMaterialsFrame,
  SelectedMaterialsSummary,
} from '@/app/study/selected-materials-view';
import { QuizBuilder } from '@/app/study/quiz-builder';
import { QuizHistoryRows, QuizHistoryView } from '@/app/study/quiz-history';
import { ActivityCards } from '@/app/study/activity-cards';
import {
  ActivityLibraryHeader,
  VocabularyBuilder,
  activityLibraryClassName,
} from '@/app/study/vocabulary-builder';
import { CapturedQuizLoading } from '@/app/components/loading/captured-quiz';
import { CapturedVocabularyLoading } from '@/app/components/loading/captured-vocabulary';
import type { TCaptureLayout } from '@/lib/skeleton-bones';
import type { IQuizJob } from '@/lib/quiz-contract';
import type { TActivityRow } from '@/lib/study-activities';

import {
  VocabularyCard,
  VocabularyCardList,
} from '@/app/study/activities/[activityId]/vocabulary-card';
import {
  VocabularyReviewToolbar,
  VocabularyReviewSummary,
  VocabularyReviewFrame,
  activityReviewClassName,
} from '@/app/study/activities/[activityId]/vocabulary-review-view';
import { ActivityReviewHeading } from '@/app/study/activities/[activityId]/activity-review-heading';
import { CapturedReviewLoading } from '@/app/components/loading/captured-review';
import type { TActivityDetail } from '@/lib/study-activity-views';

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

const jobs: IQuizJob[] = [1, 2, 3].map((position) => ({
  id: '10000000-0000-4000-8000-' + String(position).padStart(12, '0'),
  difficulty: 'medium',
  status: 'completed',
  created_at: '2026-01-01T12:00:00Z',
  updated_at: '2026-01-01T12:00:00Z',
  error_message: null,
}));
const activities: TActivityRow[] = [1, 2].map((position) => ({
  id: '10000000-0000-4000-8000-' + String(position).padStart(12, '0'),
  study_set_id: setId,
  kind: 'vocabulary',
  title: 'Example vocabulary deck ' + position,
  description: '',
  status: 'completed',
  error_message: null,
  revision: 0,
  created_at: '2026-01-01T12:00:00Z',
}));
function handleFixtureAction() {}

function FixtureMaterials() {
  return (
    <SelectedMaterialsFrame action={<Button variant="outline">Change materials</Button>}>
      <SelectedMaterialsSummary
        setId={setId}
        hasSources
        hasWarning={false}
        selected={[
          { id: setId, title: 'Example lecture material' },
          { id: jobs[1].id, title: 'Example course notes' },
        ]}
      />
    </SelectedMaterialsFrame>
  );
}

const reviewCards: TActivityDetail['cards'] = [
  'Example review term',
  'Example definition prompt',
  'Complete the example ___',
  'Example course concept',
].map((front, index) => ({
  id: '20000000-0000-4000-8000-' + String(index + 1).padStart(12, '0'),
  note_id: setId,
  kind: ['basic', 'reverse', 'cloze', 'basic'][index],
  front,
  is_suspended: false,
}));

function FixtureVocabularyReview() {
  return (
    <div className="grid gap-5">
      <ActivityReviewHeading
        setId={setId}
        kind="vocabulary"
        title="Example vocabulary deck"
        description="Review the concepts from your course material."
      />
      <div className="flex justify-end">
        <Button variant="outline">Deck options</Button>
      </div>
      <VocabularyReviewFrame>
        <VocabularyReviewToolbar
          isPreview={false}
          isLoading={false}
          onReturnToReview={handleFixtureAction}
        />
        <VocabularyCard
          front={reviewCards[0].front}
          kind="basic"
          isFlipped={false}
          isLoading={false}
          isDisabled={false}
          onFlip={handleFixtureAction}
        />
        <VocabularyReviewSummary
          queue={{ due: 0, new: 20, remaining: 20, cards: 0, upcoming: 0 }}
        />
        <VocabularyCardList
          cards={reviewCards}
          reviewId={reviewCards[0].id}
          isDisabled={false}
          onPreview={handleFixtureAction}
        />
      </VocabularyReviewFrame>
    </div>
  );
}

const materialSources: IStudySource[] = (['pptx', 'pdf', 'text'] as const).map((kind, index) => ({
  id: '10000000-0000-4000-8000-' + String(index + 1).padStart(12, '0'),
  title: ['Example lecture slides', 'Example reading material', 'Example study notes'][index],
  kind,
  is_selected: true,
  study_source_sections: [1, 2, 3].map((position) => ({
    position,
    label: 'Example section ' + position,
    status: 'ready',
    has_text: true,
  })),
}));

function FixtureMaterialLibrary() {
  return (
    <div className="study-module">
      <StudySetOverview sources={materialSources} />
      <MaterialsFrame
        action={
          <Button variant="outline" className="min-h-11">
            <Plus aria-hidden="true" /> Add material
          </Button>
        }
      >
        <MaterialSelectionCount count={3} />
        <ul className="m-0 grid list-none divide-y divide-border p-0">
          {materialSources.map((source) => (
            <MaterialRow
              key={source.id}
              source={source}
              isSelectionDisabled={false}
              onSelectionChange={handleFixtureAction}
              actions={
                <div className="flex flex-wrap gap-1">
                  <Button variant="ghost" size="sm" className="min-h-11 text-primary">
                    Rename
                  </Button>
                  <Button variant="ghost" size="sm" className="min-h-11 text-primary">
                    Replace source
                  </Button>
                </div>
              }
            />
          ))}
        </ul>
      </MaterialsFrame>
    </div>
  );
}

const savedQuiz: IGeneratedQuiz = {
  title: 'Example practice quiz',
  description: 'Practice the concepts from your selected materials.',
  author: 'Example study group',
  topic: 'Example topic',
  tags: ['Example tag'],
  model: 'fixture',
  formatVersion: 2,
  objectives: [
    {
      title: 'Example objective',
      status: 'covered',
      detail: 'Review concepts from selected notes.',
      questionIds: [],
    },
  ],
  sourceIssues: [],
  supplemental: [],
  questions: [1, 2, 3].map((position) => ({
    id: 'example-' + position,
    format: 'multiple_choice',
    originalPrompt: null,
    prompt: 'Example practice question ' + position,
    topic: 'Example topic',
    skill: 'Application',
    choices: [],
    correctChoiceIds: [],
    rubric: [],
    citations: [],
    rationale: 'Example explanation.',
    tip: 'Review the source material.',
  })),
};

function FixtureOwnerQuiz() {
  return (
    <OwnerQuizView
      setId={setId}
      details={{
        quiz: savedQuiz,
        moderationHold: false,
        publication: null,
        difficulty: 'medium',
        revision: 0,
      }}
      actions={
        <div className="flex flex-wrap gap-2">
          <Button className="min-h-11">Play wards</Button>
          <Button variant="outline" className="min-h-11">
            Edit quiz details
          </Button>
          <Button variant="outline" className="min-h-11">
            Preview for publication
          </Button>
        </div>
      }
    >
      <QuizPreviewView
        quiz={savedQuiz}
        renderQuestionAction={() => null}
        renderRationale={() => null}
        renderCitations={() => null}
      />
    </OwnerQuizView>
  );
}
function FixturePublication() {
  return (
    <PublicationPreviewView
      preview={createPublicationPreview(savedQuiz)}
      revision={0}
      quizUrl="#example-quiz"
      quizId={setId}
      publication={null}
      controls={
        <PublicationForm
          displayName="Example study group"
          hasSharingPermission={false}
          hasRemovedIdentifiers={false}
          isSaving={false}
          needsPublish
          isPublic={false}
          error=""
          onPublish={handleFixtureAction}
          onDisplayNameChange={handleFixtureAction}
          onSharingPermissionChange={handleFixtureAction}
          onRemovedIdentifiersChange={handleFixtureAction}
          onWithdraw={handleFixtureAction}
        />
      }
    />
  );
}

const progressPlan: IStudyPlan = {
  ...plan,
  topics: [
    { label: 'Example topic', practiced: 10, correct: 7 },
    { label: 'Example second topic', practiced: 5, correct: 3, partiallyCorrect: 1 },
  ],
  skills: [{ label: 'Example skill', practiced: 10, correct: 8 }],
};
const historyCohort: THistoryCohort = {
  key: '0:0:5:1:1',
  revision: 0,
  questionStart: 0,
  questionCount: 5,
  timed: true,
  scoringVersion: 1,
  results: [1, 2, 3].map((position) => ({
    id: setId + '-' + position,
    completedAt: '2026-01-0' + position + 'T12:00:00Z',
    accuracy: 50 + position * 10,
    points: 300 + position * 25,
  })),
};
const progressData: TProgressHistory = {
  days: 30,
  from: '2025-12-05T12:00:00Z',
  to: '2026-01-04T12:00:00Z',
  selectedQuizId: setId,
  quizzes: [
    { id: setId, title: 'Example practice quiz', difficulty: 'medium', currentRevision: 0 },
  ],
  cohorts: [historyCohort],
};
function FixtureHistoryResults() {
  return (
    <HistoryResults
      data={progressData}
      quiz={progressData.quizzes[0]}
      revision={0}
      timed
      selected={historyCohort}
      timezone="UTC"
      charts={<HistoryCharts cohort={historyCohort} />}
      isResultsOpen={false}
      onResultsOpenChange={handleFixtureAction}
    />
  );
}
function FixtureProgressHistory() {
  return (
    <ProgressHistoryView
      setId={setId}
      days={30}
      data={progressData}
      quiz={progressData.quizzes[0]}
      revision={0}
      timed
      cohorts={[historyCohort]}
      requestedSeries={null}
      selected={historyCohort}
      revisions={[0]}
      timezone="UTC"
      isNavigating={false}
      isFetching={false}
      isPlaceholderData={false}
      isResultsOpen={false}
      charts={<HistoryCharts cohort={historyCohort} />}
      onResultsOpenChange={handleFixtureAction}
      onFilter={handleFixtureAction}
      onReset={handleFixtureAction}
      onRetry={handleFixtureAction}
    />
  );
}

const discoveryQuizzes: TDiscoveryQuiz[] = [1, 2, 3, 4, 5, 6].map((position) => ({
  id: '30000000-0000-4000-8000-' + String(position).padStart(12, '0'),
  title: 'Example practice quiz ' + position,
  description: 'Practice concepts from student-shared study material.',
  topic: 'Example topic',
  tags: [],
  questionCount: 20,
  difficulty: 'medium',
  displayName: 'Example study group',
  likes: 4,
}));
function FixtureDiscovery({ showFeatured }: { showFeatured: boolean }) {
  return (
    <DiscoveryView
      filters={discoveryFiltersSchema.parse(showFeatured ? {} : { q: 'example' })}
      showFeatured={showFeatured}
      featured={discoveryQuizzes.slice(0, 3).map((quiz) => ({ ...quiz, players: 12 }))}
      results={{ total: 18, items: discoveryQuizzes }}
    />
  );
}

function FixtureContent({ layout }: { layout: TCaptureLayout }) {
  const quizRows = {
    jobs,
    setId,
    isManaging: false,
    isRetryDisabled: false,
    onManage: handleFixtureAction,
    onDelete: handleFixtureAction,
  };
  const activityRows = {
    items: activities,
    isManaging: false,
    confirmDelete: null,
    onDeleteTargetChange: handleFixtureAction,
    onManage: handleFixtureAction,
  };
  if (layout.startsWith('discovery-'))
    return <FixtureDiscovery showFeatured={layout.startsWith('discovery-featured')} />;
  if (layout === 'study-plan')
    return (
      <StudyPlanView
        setId={setId}
        plan={progressPlan}
        isUpdating={false}
        updateError={null}
        onDateSubmit={handleFixtureAction}
        onClearDate={handleFixtureAction}
      />
    );
  if (layout === 'progress-history') return <FixtureProgressHistory />;
  if (layout === 'progress-results') return <FixtureHistoryResults />;
  if (layout === 'progress-charts') return <HistoryCharts cohort={historyCohort} />;
  if (layout === 'owner-quiz') return <FixtureOwnerQuiz />;
  if (layout === 'quiz-publication') return <FixturePublication />;
  if (layout === 'source-review')
    return (
      <SourceReviewView
        setId={setId}
        title="Example lecture notes"
        kind="text"
        hasOriginal={false}
        selected={{
          position: 2,
          label: 'Example section',
          status: 'ready',
          body: 'Read the selected material and compare the important concepts. Review the source when a question needs more context.\n\nUse the section controls to continue through your notes and return to your materials when finished.',
        }}
        previous={1}
        next={3}
      />
    );
  if (layout === 'materials') return <FixtureMaterialLibrary />;
  if (layout === 'vocabulary-review') return <FixtureVocabularyReview />;
  if (layout === 'quiz-history') return <QuizHistoryRows {...quizRows} />;
  if (layout === 'activity-cards') return <ActivityCards {...activityRows} />;
  if (layout === 'quiz-library')
    return (
      <div className="grid min-w-0 gap-4">
        <QuizBuilder
          materials={<FixtureMaterials />}
          difficulty="easy"
          isPending={false}
          canGenerate
          onDifficultyChange={handleFixtureAction}
          onGenerate={handleFixtureAction}
        />
        <QuizHistoryView {...quizRows} />
      </div>
    );
  if (layout === 'vocabulary-library')
    return (
      <div className="grid gap-5">
        <ActivityLibraryHeader kind="vocabulary" onKindChange={handleFixtureAction} />
        <VocabularyBuilder
          materials={<FixtureMaterials />}
          variants={['basic']}
          isPending={false}
          canGenerate
          onGenerate={handleFixtureAction}
          onVariantToggle={handleFixtureAction}
        />
        <ActivityCards {...activityRows} />
        <nav aria-label="Activity pages" className="flex gap-2" />
      </div>
    );
  return <StudyOverviewView setId={setId} data={overview} plan={plan} />;
}

function FixtureLoading({ layout }: { layout: TCaptureLayout }) {
  if (layout.startsWith('discovery-'))
    return (
      <CapturedDiscoveryLoading
        showFeatured={layout.startsWith('discovery-featured')}
        isGuest={layout.endsWith('-guest')}
        label="Loading quizzes"
      />
    );
  if (
    layout === 'study-plan' ||
    layout === 'progress-history' ||
    layout === 'progress-results' ||
    layout === 'progress-charts'
  )
    return (
      <CapturedProgressLoading
        part={
          layout === 'study-plan'
            ? 'plan'
            : layout === 'progress-history'
              ? 'history'
              : layout === 'progress-results'
                ? 'results'
                : 'charts'
        }
        label="Loading progress layout"
      />
    );
  if (layout === 'owner-quiz' || layout === 'quiz-publication')
    return (
      <CapturedOwnerQuizLoading
        part={layout === 'owner-quiz' ? 'details' : 'publication'}
        label="Loading quiz details"
      />
    );
  if (layout === 'source-review') return <CapturedSourceLoading label="Loading source" />;
  if (layout === 'materials') return <CapturedMaterialsLoading label="Loading study materials" />;
  if (layout === 'vocabulary-review')
    return <CapturedReviewLoading label="Loading study activity" />;
  if (layout === 'quiz-library' || layout === 'quiz-history') {
    return (
      <CapturedQuizLoading
        part={layout === 'quiz-library' ? 'library' : 'history'}
        label="Loading quiz layout"
      />
    );
  }
  if (layout === 'vocabulary-library' || layout === 'activity-cards') {
    return (
      <CapturedVocabularyLoading
        part={layout === 'vocabulary-library' ? 'library' : 'cards'}
        label="Loading vocabulary layout"
      />
    );
  }
  return <CapturedOverviewLoading label="Loading saved study work" />;
}

/** Mount shared presentations with synthetic local data and no study controllers. */
export function SkeletonFixture({
  isCollapsed,
  isLoading,
  layout,
}: {
  isCollapsed: boolean;
  isLoading: boolean;
  layout: TCaptureLayout;
}) {
  const isActivity = layout === 'vocabulary-library' || layout === 'activity-cards';
  const frameClass = layout.startsWith('discovery-')
    ? discoveryPageClassName
    : layout === 'study-plan' || layout.startsWith('progress-')
      ? 'practice progress-workspace'
      : layout === 'source-review' || layout === 'owner-quiz' || layout === 'quiz-publication'
        ? 'practice'
        : layout === 'vocabulary-review'
          ? activityReviewClassName
          : isActivity
            ? activityLibraryClassName
            : 'library-shell';
  const content = (
    <main id="main" className={frameClass}>
      {isLoading ? (
        <FixtureLoading layout={layout} />
      ) : (
        <Skeleton
          name={layout + '-' + (isCollapsed ? 'collapsed' : 'expanded')}
          loading={false}
          snapshotConfig={
            layout === 'study-plan'
              ? { excludeSelectors: ['[data-slot=progress-indicator]'] }
              : layout === 'materials' ||
                  layout === 'owner-quiz' ||
                  layout === 'quiz-publication' ||
                  layout.startsWith('progress-')
                ? { excludeSelectors: ['details:not([open]) > :not(summary)'] }
                : undefined
          }
        >
          <div data-capture-content>
            <FixtureContent layout={layout} />
          </div>
        </Skeleton>
      )}
    </main>
  );
  if (layout.endsWith('-guest')) return content;
  return (
    <SidebarProvider data-application-shell defaultOpen={!isCollapsed}>
      <Sidebar collapsible="icon" />
      <div className="min-w-0 flex-1">{content}</div>
    </SidebarProvider>
  );
}
