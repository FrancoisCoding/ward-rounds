'use client';

import {
  Activity,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  Clock3,
  Compass,
  FileText,
  FileUp,
  FolderOpen,
  Layers3,
  LayoutDashboard,
  LineChart,
  LoaderCircle,
  Plus,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type DragEvent } from 'react';
import { Button } from '@/app/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/app/components/ui/sidebar';
import { TooltipProvider } from '@/app/components/ui/tooltip';
import { VocabularyCard } from '@/app/study/activities/[activityId]/vocabulary-card';
import { MotionControls } from '@/app/components/motion-controls';
import { InsightPreview } from './insight-preview';
import { previewUrl, type TPreviewSection } from './preview-data';

const destinations = [
  { value: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { value: 'materials', label: 'Materials', Icon: FolderOpen },
  { value: 'quizzes', label: 'Quizzes', Icon: Layers3 },
  { value: 'vocabulary', label: 'Vocabulary', Icon: BookOpen },
  { value: 'progress', label: 'Progress', Icon: LineChart },
  { value: 'discovery', label: 'Discovery', Icon: Compass },
] as const;

interface IPreviewContext {
  section: TPreviewSection;
  isEmpty: boolean;
}

function WorkspaceNavigation({ section, isEmpty }: IPreviewContext) {
  const { setOpenMobile } = useSidebar();
  const router = useRouter();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="gap-6 px-4 py-6">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/design-preview"
            aria-label="Ward Rounds homepage preview"
            className="preview-brand overflow-hidden"
          >
            <span className="preview-brand-mark">
              <Activity className="size-5" aria-hidden="true" />
            </span>
            <span className="preview-brand-name whitespace-nowrap">Ward Rounds</span>
          </Link>
          <Button
            variant="ghost"
            size="icon-lg"
            className="size-11 lg:hidden"
            aria-label="Close navigation"
            onClick={() => setOpenMobile(false)}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
        <div className="preview-context-switcher grid gap-2">
          <p className="text-xs font-medium text-muted-foreground">Example study set</p>
          <Select
            value={isEmpty ? 'empty' : 'adult-health'}
            items={[
              { value: 'adult-health', label: 'Adult health' },
              { value: 'empty', label: 'Empty workspace' },
            ]}
            onValueChange={(value) => router.push(previewUrl(section, value === 'empty'))}
          >
            <SelectTrigger
              aria-label="Example study set"
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-border bg-card px-3 text-sm font-semibold"
            >
              <SelectValue />
              <ChevronDown className="size-4" aria-hidden="true" />
            </SelectTrigger>
            <SelectContent label="Example study sets">
              <SelectItem value="adult-health">Adult health</SelectItem>
              <SelectItem value="empty">Empty workspace</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Workspace navigation">
          <SidebarGroup className="px-3">
            <SidebarGroupLabel>Study space</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {destinations.map(({ value, label, Icon }) => (
                  <SidebarMenuItem key={value}>
                    <SidebarMenuButton
                      isActive={value === section}
                      tooltip={label}
                      size="lg"
                      render={
                        <Link
                          href={previewUrl(value, isEmpty)}
                          aria-label={label}
                          aria-current={value === section ? 'page' : undefined}
                          onClick={() => setOpenMobile(false)}
                        />
                      }
                    >
                      <Icon aria-hidden="true" />
                      <span>{label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </nav>
      </SidebarContent>
      <SidebarFooter className="gap-3 border-t border-border p-4">
        <div className="preview-context-switcher grid gap-2 text-xs text-muted-foreground">
          <p className="font-semibold text-foreground">A preview, not your account</p>
          <p>All study sets and history here are examples. Your existing material is unchanged.</p>
          <Link href="/trust" className="inline-flex min-h-11 items-center text-primary">
            Trust and support <ChevronRight className="ml-1 size-3" aria-hidden="true" />
          </Link>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

function StudyTasks() {
  return (
    <section aria-labelledby="preview-tasks-heading">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="preview-tasks-heading">A good next step</h2>
        <span className="text-xs text-muted-foreground">Example plan</span>
      </div>
      {[
        {
          title: 'Practice respiratory priorities',
          detail: 'Recognize the cues. Choose the first assessment.',
          Icon: Circle,
          section: 'quizzes' as const,
        },
        {
          title: 'Review assessment vocabulary',
          detail: 'Recall the definition before revealing the answer.',
          Icon: Clock3,
          section: 'vocabulary' as const,
        },
        {
          title: 'Revisit the rationale',
          detail: 'Connect your decision to the source material.',
          Icon: BookOpen,
          section: 'progress' as const,
        },
      ].map(({ title, detail, Icon, section }) => (
        <Link
          key={title}
          href={previewUrl(section)}
          className="preview-task-row group flex min-h-20 items-center gap-4"
        >
          <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{title}</span>
            <span className="mt-1 block text-xs text-muted-foreground">{detail}</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      ))}
    </section>
  );
}

function GenerationPreview() {
  const [isOpen, setOpen] = useState(false);
  return (
    <section
      className="grid gap-3 border-t border-border pt-6"
      aria-label="Generation task preview"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg!">Behind the scenes</h2>
        <span className="text-xs text-muted-foreground">Example state</span>
      </div>
      <Button
        variant="ghost"
        className="h-auto! justify-start gap-3 whitespace-normal px-0! text-left"
        aria-expanded={isOpen}
        aria-controls="preview-generation-details"
        onClick={() => setOpen((current) => !current)}
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-ward-mint">
          <LoaderCircle className="size-4" aria-hidden="true" />
        </span>
        <span className="flex-1">
          <span className="block text-sm font-semibold">Respiratory care quiz</span>
          <span className="block text-xs font-normal text-muted-foreground">
            Processing · 2 source materials
          </span>
        </span>
        <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
      </Button>
      {isOpen && (
        <div id="preview-generation-details" className="grid gap-3 rounded-lg bg-muted p-4 text-sm">
          <p className="font-semibold">Preparing your practice</p>
          <p className="text-muted-foreground">
            This example shows the processing state. The finished interface will show saved job
            status and only the processing steps reported by the server.
          </p>
          <p className="text-xs text-muted-foreground">
            No quiz is being generated in this preview.
          </p>
        </div>
      )}
    </section>
  );
}

function OverviewPreview() {
  return (
    <div className="preview-overview-grid">
      <div className="grid min-w-0 gap-8">
        <section
          className="rounded-xl border border-primary/15 bg-ward-mint p-6 sm:p-8"
          aria-labelledby="preview-resume-title"
        >
          <div className="mb-5 flex items-center gap-2 text-xs font-semibold text-primary">
            <span className="size-1.5 rounded-full bg-primary" />
            Make time for one round
          </div>
          <h2 id="preview-resume-title" className="text-2xl!">
            Respiratory care
          </h2>
          <p className="mt-2! max-w-lg text-sm text-muted-foreground">
            Work through priority assessments and a linked patient case. Review the reasoning after
            you answer.
          </p>
          <div className="my-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-primary">
            <span>5 questions</span>
            <span>Clinical decisions</span>
            <span>Source references</span>
          </div>
          <Button asChild>
            <Link href="/sample">
              Practice the sample ward <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
          <p className="mt-3! text-xs text-muted-foreground">
            Example study context · Opens the existing sample
          </p>
        </section>
        <StudyTasks />
        <GenerationPreview />
      </div>
      <div className="grid min-w-0 gap-6">
        <InsightPreview />
        <section
          className="grid gap-3 rounded-xl border border-border p-5"
          aria-labelledby="preview-recall-title"
        >
          <p className="preview-kicker text-primary">A different kind of practice</p>
          <h2 id="preview-recall-title" className="text-xl!">
            A few cards. A little stronger recall.
          </h2>
          <p className="text-sm text-muted-foreground">
            Flashcards have their own review rhythm. Your recall ratings stay separate from quiz
            scores.
          </p>
          <Link
            href={previewUrl('vocabulary')}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
          >
            Preview vocabulary <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </section>
      </div>
    </div>
  );
}

function MaterialsPreview() {
  const [files, setFiles] = useState<string[]>([]);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  function handleFiles(selected: FileList | null) {
    if (!selected) return;
    const list = Array.from(selected);
    if (list.some((file) => file.size > 50_000_000)) {
      setError('Each file must be 50 MB or smaller.');
      return;
    }
    setError('');
    setFiles(list.map((file) => file.name));
  }
  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    handleFiles(event.dataTransfer.files);
  }
  return (
    <section className="grid max-w-4xl gap-8" aria-label="Materials preview">
      <div
        className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-input bg-card px-5 py-8 text-center"
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
      >
        <span className="grid size-12 place-items-center rounded-xl bg-ward-mint">
          <FileUp aria-hidden="true" className="size-5 text-primary" />
        </span>
        <h2 className="text-xl!">Bring your course material</h2>
        <p className="text-sm text-muted-foreground">
          Drop slides, PDFs, or notes here. Up to 50 MB per file.
        </p>
        <input
          ref={input}
          type="file"
          multiple
          className="sr-only"
          aria-label="Select preview files"
          onChange={(event) => handleFiles(event.target.files)}
          tabIndex={-1}
        />
        <Button variant="outline" onClick={() => input.current?.click()}>
          Browse files
        </Button>
        <p className="text-xs text-muted-foreground">
          Preview only. Selected files stay on this device and are not uploaded.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!!files.length && (
        <div role="status" className="rounded-lg bg-ward-mint p-4 text-sm">
          Selected locally: {files.join(', ')}
        </div>
      )}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg!">In this example set</h2>
          <span className="text-xs text-muted-foreground">2 materials</span>
        </div>
        {['Respiratory assessment · Lecture slides', 'Priority nursing actions · Course notes'].map(
          (title) => (
            <div key={title} className="preview-task-row flex items-center gap-4">
              <FileText className="size-5 shrink-0 text-primary" aria-hidden="true" />
              <span className="flex-1 text-sm font-medium">{title}</span>
              <span className="flex items-center gap-1 text-xs text-primary">
                <Check className="size-3" aria-hidden="true" />
                Ready
              </span>
            </div>
          ),
        )}
      </div>
    </section>
  );
}

function VocabularyPreview() {
  const [isFlipped, setFlipped] = useState(false);
  return (
    <section className="grid max-w-3xl gap-5" aria-label="Vocabulary preview">
      <p className="text-sm text-muted-foreground">
        An example recall card. Flipping it does not save a review or change your schedule.
      </p>
      <VocabularyCard
        front="Assessment"
        back="Gather and interpret findings."
        context="Compare current findings with the prior assessment."
        kind="basic"
        isFlipped={isFlipped}
        isLoading={false}
        isDisabled={false}
        onFlip={() => setFlipped((current) => !current)}
      />
      <p className="text-center text-xs text-muted-foreground">
        Example only · Self-rated recall is separate from quiz accuracy.
      </p>
    </section>
  );
}

function EmptyWorkspace() {
  return (
    <section
      className="mx-auto grid max-w-lg justify-items-start gap-5 py-12"
      aria-labelledby="empty-workspace-title"
    >
      <FolderOpen className="size-8 text-primary" aria-hidden="true" />
      <h2 id="empty-workspace-title">Room for your first study set.</h2>
      <p className="text-muted-foreground">
        Keep material for a course or an exam together, then turn it into practice. Start with a
        lecture deck, a reading, or a page of notes.
      </p>
      <Button asChild>
        <Link href="/study">
          <Plus className="size-4" aria-hidden="true" />
          Open your study library
        </Link>
      </Button>
      <p className="text-xs text-muted-foreground">
        This is the empty-state preview, not the state of your account.
      </p>
    </section>
  );
}

/** Preview the application shell and key states without reading or changing private study data. */
export function WorkspacePreview({ section, isEmpty }: IPreviewContext) {
  const current = destinations.find((item) => item.value === section)!;
  return (
    <TooltipProvider>
      <SidebarProvider>
        <WorkspaceNavigation section={section} isEmpty={isEmpty} />
        <SidebarInset id="main" className="min-w-0 bg-transparent">
          <header className="flex min-h-20 items-center justify-between gap-3 border-b border-border px-4 sm:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <SidebarTrigger />
              <span className="text-sm text-muted-foreground">{current.label}</span>
              <span className="hidden text-border sm:inline">/</span>
              <span className="hidden text-sm font-medium sm:inline">
                {isEmpty ? 'No study set selected' : 'Adult health'}
              </span>
            </div>
            <MotionControls />
          </header>
          <div className="preview-workspace-content w-full">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="grid gap-2">
                <p className="preview-kicker text-primary">
                  {isEmpty ? 'Your study space' : 'Adult health / Example workspace'}
                </p>
                <h1>{section === 'overview' ? 'Your study overview' : current.label}</h1>
                <p className="text-sm text-muted-foreground">
                  {section === 'overview'
                    ? 'A clear next step. A little more confidence.'
                    : 'A preview of the proposed layout. Your saved work is unchanged.'}
                </p>
              </div>
              {section === 'overview' && !isEmpty && (
                <Button variant="outline" asChild>
                  <Link href={previewUrl('materials')}>
                    <Plus className="size-4" aria-hidden="true" />
                    Add material
                  </Link>
                </Button>
              )}
            </div>
            {isEmpty ? (
              <EmptyWorkspace />
            ) : section === 'overview' ? (
              <OverviewPreview />
            ) : section === 'materials' ? (
              <MaterialsPreview />
            ) : section === 'progress' ? (
              <div className="max-w-3xl">
                <InsightPreview />
              </div>
            ) : section === 'vocabulary' ? (
              <VocabularyPreview />
            ) : section === 'quizzes' ? (
              <section className="grid max-w-3xl gap-6" aria-label="Example quiz">
                <div className="rounded-xl border border-border bg-card p-6">
                  <p className="preview-kicker mb-3! text-primary">Sample ward</p>
                  <h2>Respiratory care</h2>
                  <p className="mt-3! text-sm text-muted-foreground">
                    5 questions covering priority assessment and a linked patient case. This opens
                    the existing sample rather than creating a saved attempt in your account.
                  </p>
                  <Button asChild className="mt-6">
                    <Link href="/sample">
                      Practice the sample ward <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
                <GenerationPreview />
              </section>
            ) : (
              <section className="grid max-w-xl gap-4 py-8">
                <Compass aria-hidden="true" className="size-8 text-primary" />
                <h2>Learn with the community.</h2>
                <p className="text-muted-foreground">
                  Public quizzes, recent favorites, and high scores stay part of the study
                  experience.
                </p>
                <Button asChild className="justify-self-start">
                  <Link href="/discover">
                    Browse public quizzes <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
              </section>
            )}
            <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-xs text-muted-foreground">
              <span>Design preview · Example data, not your study history</span>
              <Link href="/trust" className="inline-flex min-h-11 items-center text-primary">
                Trust, policies, and support <ChevronRight className="size-3" aria-hidden="true" />
              </Link>
            </footer>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
