'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { SiteHeader } from './site-header';

interface IQuizFocusContext {
  isFocused: boolean;
  setFocused: (value: boolean) => void;
}
const QuizFocusContext = createContext<IQuizFocusContext | null>(null);

interface IQuizFocusProviderProps {
  children: ReactNode;
  initialFocused?: boolean;
  exitHref: string;
  exitLabel: string;
  current?: 'sample';
}
interface IQuizSecondaryProps {
  children: ReactNode;
}

/** Keep navigation changes separate from the mounted quiz, timer, and sound engine. */
export function QuizFocusProvider({
  children,
  initialFocused = false,
  exitHref,
  exitLabel,
  current,
}: IQuizFocusProviderProps) {
  const [isFocused, setFocused] = useState(initialFocused);
  const value = useMemo(() => ({ isFocused, setFocused }), [isFocused]);
  return (
    <QuizFocusContext.Provider value={value}>
      <div data-quiz-focus={isFocused}>
        <SiteHeader
          current={current}
          focusExit={isFocused ? { href: exitHref, label: exitLabel } : undefined}
        />
        {children}
        {isFocused && (
          <footer className="quiz-focus-help" aria-label="Quiz support">
            <Link href="/trust">Help &amp; policies</Link>
          </footer>
        )}
      </div>
    </QuizFocusContext.Provider>
  );
}

/** Register active gameplay without changing any saved attempt or answer state. */
export function useQuizFocus(isActive: boolean) {
  const context = useContext(QuizFocusContext);
  const setFocused = context?.setFocused;
  useEffect(() => {
    setFocused?.(isActive);
    return () => setFocused?.(false);
  }, [isActive, setFocused]);
  return context?.isFocused ?? false;
}

/** Keep secondary content mounted, including comment drafts, outside the active test view. */
export function QuizSecondary({ children }: IQuizSecondaryProps) {
  const context = useContext(QuizFocusContext);
  return (
    <div data-quiz-secondary hidden={context?.isFocused}>
      {children}
    </div>
  );
}

/** Read presentation state without registering or changing the active quiz. */
export function useQuizFocusState() {
  return useContext(QuizFocusContext)?.isFocused ?? false;
}
