import Link from 'next/link';
import { SiteHeader } from './components/site-header';
import { Button } from './components/ui/button';
import { privateMetadata } from './site-metadata';

export const metadata = privateMetadata('Page not found',
  'Find your way back to Ward Rounds or open the study library.');

export default function NotFound() {
  return <>
    <SiteHeader />
    <main id="main" className="practice">
      <h1>Page not found</h1>
      <p>This page may have moved or the link may have expired.</p>
      <Button asChild className="min-h-11"><Link href="/">Return to Ward Rounds</Link></Button>
    </main>
  </>;
}
