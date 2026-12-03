import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/app/components/site-header';
import { Card, CardContent } from '@/app/components/ui/card';
import { supportEmail, trustPages } from '@/lib/trust-content';

export const metadata: Metadata = {
  title: 'Trust Center',
  description: 'Privacy, responsible sharing, accessibility, and support at Ward Rounds.',
  alternates: { canonical: '/trust' },
};

/** Explain actual product safeguards and connect visitors to policies and support. */
export default function TrustCenterPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <p className="eyebrow">Policies and support</p>
        <h1>Trust Center</h1>
        <p className="max-w-2xl text-muted-foreground">
          Know how your materials are used, choose what you share, and get help when you need it.
        </p>
        <section aria-labelledby="trust-practices" className="my-6 rounded-lg bg-ward-mint p-5">
          <h2 id="trust-practices" className="mt-0 text-xl">
            Your learning, your sharing choices
          </h2>
          <ul className="mb-0 grid gap-2 pl-5">
            <li>Study materials and new quizzes start private.</li>
            <li>Review the public preview before publishing a quiz.</li>
            <li>Leaderboard sharing is optional; source uploads stay private.</li>
            <li>AI-generated study content needs your review against course sources.</li>
          </ul>
        </section>
        <nav aria-label="Trust Center resources" className="grid gap-3 sm:grid-cols-2">
          {trustPages.map((page) => (
            <Card key={page.slug} className="gap-0 py-0">
              <CardContent className="p-4">
                <h2 className="m-0 text-lg">
                  <Link
                    href={'/trust/' + page.slug}
                    className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline"
                  >
                    {page.title}
                  </Link>
                </h2>
                <p className="mb-0 text-sm text-muted-foreground">{page.description}</p>
              </CardContent>
            </Card>
          ))}
        </nav>
        <p className="mt-6 text-sm">
          Need help?{' '}
          <a className="toplink" href={'mailto:' + supportEmail}>
            {supportEmail}
          </a>
        </p>
      </main>
    </>
  );
}
