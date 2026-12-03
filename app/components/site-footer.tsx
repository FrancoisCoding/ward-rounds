import Link from 'next/link';
import { copyrightOwner, trustPages } from '@/lib/trust-content';

/** Offer the same approved policy and support destinations across the site. */
export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-border bg-card px-4 py-6 text-sm text-muted-foreground">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:justify-between">
        <p className="m-0 shrink-0">
          © {new Date().getFullYear()} {copyrightOwner}
        </p>
        <nav aria-label="Policies and support" className="flex max-w-3xl flex-wrap gap-x-5 gap-y-1">
          <Link
            className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline"
            href="/trust"
          >
            Trust Center
          </Link>
          {trustPages.map((page) => (
            <Link
              key={page.slug}
              href={'/trust/' + page.slug}
              className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline"
            >
              {page.title}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
