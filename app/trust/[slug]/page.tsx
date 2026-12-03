import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteHeader } from '@/app/components/site-header';
import { supportEmail, trustPages } from '@/lib/trust-content';

interface IPolicyPageProps {
  params: Promise<{ slug: string }>;
}

/** Use unique policy metadata and keep missing policy paths out of search results. */
export async function generateMetadata({ params }: IPolicyPageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = trustPages.find((item) => item.slug === slug);
  if (!page) return { title: 'Page unavailable', robots: { index: false, follow: false } };
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: '/trust/' + slug },
  };
}

/** Render the approved policy wording as readable, accessible page sections. */
export default async function PolicyPage({ params }: IPolicyPageProps) {
  const { slug } = await params;
  const page = trustPages.find((item) => item.slug === slug);
  if (!page) notFound();
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <Link href="/trust" className="toplink inline-flex min-h-11 items-center">
          Trust Center
        </Link>
        <h1>{page.title}</h1>
        <p className="text-muted-foreground">{page.description}</p>
        <article className="mt-6 space-y-6 leading-relaxed" aria-label={page.title}>
          {page.sections.map((section) => (
            <section key={section.title}>
              <h2 className="text-xl">{section.title}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </section>
          ))}
        </article>
        <p className="mt-8 border-t border-border pt-4 text-sm">
          Questions?{' '}
          <a href={'mailto:' + supportEmail} className="toplink">
            {supportEmail}
          </a>
        </p>
      </main>
    </>
  );
}
