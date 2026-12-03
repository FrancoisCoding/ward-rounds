'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BookOpen,
  ChevronDown,
  Compass,
  FolderOpen,
  Layers3,
  LayoutDashboard,
  LineChart,
  LogOut,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { z } from 'zod';
import { studySetSchema } from '@/lib/study-contract';
import { studyUrl, studyViewSchema, type TStudyView } from '@/lib/study-navigation';
import { copyrightOwner, trustPages } from '@/lib/trust-content';
import { send } from '@/app/study/requests';
import { sessionSchema } from '@/app/study/study-ui';
import { MotionControls } from './motion-controls';
import { Button } from './ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Skeleton } from './ui/skeleton';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from './ui/sidebar';
import { TooltipProvider } from './ui/tooltip';

interface IStudyScope {
  setId: string;
  view: TStudyView;
}
interface IStudyNavigation {
  setScope: (scope: IStudyScope | null) => void;
}
const StudyNavigation = createContext<IStudyNavigation | null>(null);

const destinations = [
  { view: 'overview', title: 'Overview', Icon: LayoutDashboard },
  { view: 'materials', title: 'Materials', Icon: FolderOpen },
  { view: 'quizzes', title: 'Quizzes', Icon: Layers3 },
  { view: 'vocabulary', title: 'Vocabulary', Icon: BookOpen },
  { view: 'progress', title: 'Progress', Icon: LineChart },
] as const;

/** Supply validated activity/source context to the shared navigation as its detail loads. */
export function useStudyScope(setId?: string, view?: TStudyView) {
  const setScope = useContext(StudyNavigation)?.setScope;
  useEffect(() => {
    if (!setScope || !setId || !view) return;
    setScope({ setId, view });
    return () => setScope(null);
  }, [setScope, setId, view]);
}

/** Bridge a server-validated source context into the client navigation without a second query. */
export function StudyScope({ setId, view }: IStudyScope) {
  useStudyScope(setId, view);
  return null;
}

interface IApplicationShellProps {
  children: ReactNode;
  email: string;
  isModerator: boolean;
}

function CourseNavigation({
  email,
  isModerator,
  scope,
}: Omit<IApplicationShellProps, 'children'> & {
  scope: IStudyScope | null;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const client = useQueryClient();
  const { setOpenMobile } = useSidebar();
  const sets = useQuery({
    queryKey: ['study-sets', email],
    queryFn: () => send('/api/study-sets', studySetSchema.array()),
  });
  const pathSet = z.uuid().safeParse(pathname.match(/\/study\/sets\/([^/]+)/)?.[1]).data;
  const querySet = z.uuid().safeParse(params.get('setId')).data;
  const isDiscovery = pathname === '/discover';
  const isDetail = /\/study\/(activities|sources)\//.test(pathname);
  const selectedId =
    pathSet ?? querySet ?? scope?.setId ?? (!isDetail ? sets.data?.[0]?.id : undefined);
  const selected = sets.data?.find((set) => set.id === selectedId);
  const rootView =
    studyViewSchema.safeParse(params.get('view')).data ?? (querySet ? 'materials' : 'overview');
  const view: TStudyView = pathname.includes('/plan')
    ? 'progress'
    : pathname.includes('/quizzes/')
      ? 'quizzes'
      : pathname.includes('/sources/')
        ? 'materials'
        : pathname.includes('/activities')
          ? (scope?.view ?? (params.get('kind') === 'scenario' ? 'quizzes' : 'vocabulary'))
          : rootView;
  const signOut = useMutation({
    mutationFn: () => send('/api/session', sessionSchema, { method: 'DELETE' }),
    onSuccess: () => {
      client.clear();
      router.replace('/study');
      router.refresh();
    },
  });
  function handleSetChange(value: string | null) {
    if (!value) return;
    setOpenMobile(false);
    if (isDiscovery) {
      const next = new URLSearchParams(params.toString());
      next.set('setId', value);
      router.push('/discover?' + next.toString());
    } else router.push(studyUrl(view, value));
  }
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="gap-6 px-4 py-6">
        <div className="flex items-center justify-between gap-2">
          <Link href="/" aria-label="Ward Rounds" className="application-brand">
            <span className="application-brand-mark">
              <Activity className="size-5" aria-hidden="true" />
            </span>
            <span className="application-brand-name">Ward Rounds</span>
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
        <div className="application-context grid gap-2">
          <p className="m-0 text-xs font-semibold text-muted-foreground">Study set</p>
          {sets.isPending ? (
            <Skeleton className="h-11" />
          ) : (
            <Select
              value={selected?.id ?? null}
              items={sets.data?.map((set) => ({ value: set.id, label: set.title })) ?? []}
              onValueChange={handleSetChange}
            >
              <SelectTrigger
                aria-label="Study set"
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-border bg-card px-3 text-left text-sm font-semibold"
              >
                <SelectValue placeholder="Choose a study set" />
                <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
              </SelectTrigger>
              <SelectContent label="Your study sets">
                {sets.data?.map((set) => (
                  <SelectItem key={set.id} value={set.id}>
                    {set.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {sets.error && (
            <div role="status" className="text-xs text-destructive">
              <p>{sets.error.message}</p>
              <Button variant="ghost" onClick={() => sets.refetch()}>
                Reload study sets
              </Button>
            </div>
          )}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Study navigation">
          <SidebarGroup className="px-3">
            <SidebarGroupLabel>Your study space</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {destinations.map(({ view: destination, title, Icon }) => (
                  <SidebarMenuItem key={destination}>
                    <SidebarMenuButton
                      size="lg"
                      isActive={!isDiscovery && view === destination}
                      tooltip={title}
                      render={
                        <Link
                          href={studyUrl(destination, selectedId)}
                          aria-label={title}
                          aria-current={!isDiscovery && view === destination ? 'page' : undefined}
                          onClick={() => setOpenMobile(false)}
                        />
                      }
                    >
                      <Icon aria-hidden="true" />
                      <span>{title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    size="lg"
                    tooltip="Discovery"
                    isActive={isDiscovery}
                    render={
                      <Link
                        href={'/discover' + (selectedId ? '?setId=' + selectedId : '')}
                        aria-label="Discovery"
                        aria-current={isDiscovery ? 'page' : undefined}
                        onClick={() => setOpenMobile(false)}
                      />
                    }
                  >
                    <Compass aria-hidden="true" />
                    <span>Discovery</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </nav>
        <div className="application-context px-4 pt-4">
          <Button asChild variant="outline" className="min-h-11 w-full justify-start">
            <Link href={studyUrl('materials', selectedId) + '&create=1'}>
              <Plus aria-hidden="true" />
              New study set
            </Link>
          </Button>
        </div>
      </SidebarContent>
      <SidebarFooter className="gap-2 border-t border-border p-3">
        {isModerator && (
          <Button variant="ghost" asChild className="application-context justify-start">
            <Link href="/moderation">
              <ShieldCheck aria-hidden="true" />
              Moderation queue
            </Link>
          </Button>
        )}
        <Button
          variant="ghost"
          className="justify-start"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate()}
        >
          <LogOut aria-hidden="true" />
          <span className="application-context">
            {signOut.isPending ? 'Signing out…' : 'Sign out'}
          </span>
        </Button>
        {signOut.error && (
          <p role="alert" className="text-xs text-destructive">
            {signOut.error.message}
          </p>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}

/** Keep study navigation and private query data within one verified account layout. */
export function ApplicationShell({ children, email, isModerator }: IApplicationShellProps) {
  const [scope, setScope] = useState<IStudyScope | null>(null);
  const pathname = usePathname();
  const params = useSearchParams();
  const currentSet =
    z.uuid().safeParse(pathname.match(/\/study\/sets\/([^/]+)/)?.[1]).data ??
    z.uuid().safeParse(params.get('setId')).data ??
    scope?.setId;
  return (
    <StudyNavigation.Provider value={{ setScope }}>
      <TooltipProvider>
        <SidebarProvider data-application-shell>
          <CourseNavigation email={email} isModerator={isModerator} scope={scope} />
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="application-header">
              <div className="flex items-center gap-3">
                <SidebarTrigger />
                <Link
                  href={studyUrl('overview', currentSet)}
                  className="text-sm font-semibold no-underline"
                >
                  Study library
                </Link>
              </div>
              <MotionControls />
            </header>
            <div className="flex-1">{children}</div>
            <footer className="application-footer">
              <p>
                © {new Date().getFullYear()} {copyrightOwner}
              </p>
              <nav aria-label="Policies and support">
                <Link href="/trust">Trust Center</Link>
                {trustPages.map((page) => (
                  <Link key={page.slug} href={'/trust/' + page.slug}>
                    {page.title}
                  </Link>
                ))}
              </nav>
            </footer>
          </div>
        </SidebarProvider>
      </TooltipProvider>
    </StudyNavigation.Provider>
  );
}
