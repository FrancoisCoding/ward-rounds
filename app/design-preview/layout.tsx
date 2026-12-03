import type { ReactNode } from 'react';
import '@fontsource-variable/manrope';
import './preview.css';

/** Scope the proposed visual system to a reviewable, non-production preview. */
export default function PreviewLayout({ children }: { children: ReactNode }) {
  return <div className="design-preview">{children}</div>;
}
