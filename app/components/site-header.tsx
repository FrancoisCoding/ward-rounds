import { Activity, BookOpen, Gamepad2 } from 'lucide-react';
import Link from 'next/link';
import { Button } from './ui/button';

import { MotionControls } from './motion-controls';

/** Render full site navigation or the active quiz's explicit exit and motion controls. */
export function SiteHeader({
  current,
  focusExit,
}: {
  current?: 'study' | 'sample' | 'discover';
  focusExit?: { href: string; label: string };
}) {
  return (
    <header className="site-header">
      <div className="site-header-inner flex-wrap">
        <Link href="/" className="site-brand">
          <span className="site-brand-icon">
            <Activity aria-hidden="true" />
          </span>
          <span>Ward Rounds</span>
        </Link>
        <nav
          aria-label={focusExit ? 'Quiz navigation' : 'Main navigation'}
          className="flex max-w-full flex-wrap items-center gap-1 sm:gap-2"
        >
          {focusExit ? (
            <Button asChild variant="outline" className="min-h-11">
              <Link href={focusExit.href}>{focusExit.label}</Link>
            </Button>
          ) : (
            <>
              <Button
                asChild
                variant={current === 'study' ? 'secondary' : 'ghost'}
                className="min-h-11 px-2.5 sm:px-4"
              >
                <Link href="/study" aria-current={current === 'study' ? 'page' : undefined}>
                  <BookOpen aria-hidden="true" className="hidden sm:block" />
                  <span className="sm:hidden" aria-hidden="true">
                    Library
                  </span>
                  <span className="sr-only sm:not-sr-only">Study library</span>
                </Link>
              </Button>
              <Button
                asChild
                variant={current === 'discover' ? 'secondary' : 'ghost'}
                className="min-h-11 px-2.5 sm:px-4"
              >
                <Link href="/discover" aria-current={current === 'discover' ? 'page' : undefined}>
                  Discover
                </Link>
              </Button>

              <Button
                asChild
                variant={current === 'sample' ? 'secondary' : 'ghost'}
                className="min-h-11 px-2.5 sm:px-4"
              >
                <Link href="/sample" aria-current={current === 'sample' ? 'page' : undefined}>
                  <Gamepad2 aria-hidden="true" className="hidden sm:block" />
                  Sample ward
                </Link>
              </Button>
            </>
          )}
          <MotionControls />
        </nav>
      </div>
    </header>
  );
}
