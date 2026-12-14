import { Activity, ArrowRight, Check, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/app/components/ui/button';
import { copyrightOwner, trustPages } from '@/lib/trust-content';
import { sampleQuestions } from '@/app/sample/questions';
import { SiteHeader } from './site-header';

/** Keep the existing identity recognizable while reducing decorative navigation chrome. */
export function ProductBrand() {
  return (
    <Link href="/design-preview" className="product-brand">
      <span className="brand-tile">
        <Activity aria-hidden="true" />
      </span>
      Ward Rounds
    </Link>
  );
}

/** Show authored sample content, rather than inventing a result or student testimonial. */
function ProductPreview() {
  const question = sampleQuestions[0];
  return (
    <figure className="product-demo" aria-label="Sample ward product preview">
      <figcaption className="flex flex-wrap items-center justify-between gap-3 bg-raised px-5 py-3.5">
        <span className="pixel-label">Sample ward</span>
        <span className="text-sm font-bold text-muted-foreground">Priority assessment</span>
      </figcaption>
      <div className="grid gap-4 p-5 sm:p-6">
        <p className="text-[0.9375rem] font-bold text-muted-foreground">
          Question 1 of {sampleQuestions.length}
        </p>
        <div className="pips" aria-hidden="true">
          {sampleQuestions.map((item, index) => (
            <span key={item.id} data-state={index === 0 ? 'done' : undefined} />
          ))}
        </div>
        <p className="text-xl font-extrabold leading-snug">{question.prompt}</p>
        <div className="grid gap-2.5">
          {question.choices.slice(0, 3).map((choice, index) => (
            <div
              key={choice.id}
              className={'product-demo-answer' + (index === 0 ? ' is-selected' : '')}
            >
              <span className="product-demo-key">
                {index === 0 ? (
                  <Check className="size-4" aria-hidden="true" />
                ) : (
                  String.fromCharCode(65 + index)
                )}
              </span>
              <span>{choice.text}</span>
              {index === 0 && (
                <span className="ml-auto text-xs font-extrabold text-primary">Correct</span>
              )}
            </div>
          ))}
        </div>
        <div className="grid gap-1.5 rounded-[0.875rem] bg-background px-4 py-4">
          <p className="text-sm font-extrabold text-primary">Why this comes first</p>
          <p className="leading-normal">{question.rationale}</p>
        </div>
        <p className="text-xs text-dim">Example answer shown. Play the sample to answer for yourself.</p>
      </div>
    </figure>
  );
}

/** Present the approved policy destinations in a quiet footer. */
export function ProductFooter() {
  return (
    <footer data-site-footer className="product-footer product-design">
      <div className="product-container flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
        <p className="text-sm text-dim">
          Ward Rounds © {new Date().getFullYear()} {copyrightOwner}
        </p>
        <nav aria-label="Policies and support" className="flex flex-wrap gap-x-5 text-sm font-semibold">
          <Link href="/trust">Trust Center</Link>
          {trustPages.map((page) => (
            <Link href={'/trust/' + page.slug} key={page.slug}>
              {page.title}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}

/** Preview a product-led homepage with varied composition and one dominant next action. */
export function ProductHome({ isPreview = false }: { isPreview?: boolean }) {
  return (
    <>
      {isPreview ? (
        <header className="product-container product-header">
          <ProductBrand />
          <nav aria-label="Main navigation" className="flex items-center gap-3 sm:gap-6 text-sm">
            <Link href="/discover" className="hidden sm:inline">
              Discover
            </Link>
            <Button asChild variant="outline">
              <Link href="/study">
                Open study library <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </nav>
        </header>
      ) : (
        <SiteHeader />
      )}
      <main id="main" className="product-design dot-grid">
        <div className="product-container">
          <section className="product-hero" aria-labelledby="product-home-title">
            <div className="grid justify-items-start gap-6">
              <p className="product-kicker">For nursing and medical students</p>
              <h1 id="product-home-title">Study your notes. Think like a clinician.</h1>
              <p className="max-w-lg text-lg leading-relaxed text-muted-foreground">
                Upload your lecture slides and notes. Ward Rounds turns them into quiz levels you
                play through, with a clear rationale after every answer.
              </p>
              <div className="flex flex-wrap items-center gap-x-7 gap-y-5">
                <Button asChild size="lg">
                  <Link href="/study">
                    Open study library <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
                <Link href="/sample" className="product-link">
                  Try a sample ward first <ChevronRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
              <p className="text-sm text-dim">Your uploaded materials stay private.</p>
            </div>
            <ProductPreview />
          </section>
          <section className="product-how" aria-labelledby="how-to-play">
            <div className="flex items-center gap-4">
              <h2 id="how-to-play" className="pixel-label text-foreground!">
                How to play
              </h2>
              <span className="h-0.5 flex-1 bg-line-soft" aria-hidden="true" />
            </div>
            <ol className="product-workflow">
              {[
                [
                  'Bring what you’re studying',
                  'Upload a lecture deck, add a PDF, or paste your notes and objectives.',
                ],
                [
                  'Play through wards',
                  'Answer clinical questions and patient cases. Score 80% to unlock the next ward, and earn bonus points for fast, correct answers.',
                ],
                [
                  'Know what to revisit',
                  'Review the rationale, return to your sources, and focus your next session.',
                ],
              ].map(([title, detail], index) => (
                <li key={title} className="arcade-panel grid content-start gap-3 p-6 shadow-none!">
                  <span className="product-step" aria-hidden="true">{index + 1}</span>
                  <h3 className="text-xl! font-extrabold">{title}</h3>
                  <p className="text-muted-foreground">{detail}</p>
                </li>
              ))}
            </ol>
            <div className="flex justify-center pt-4">
              <Button asChild size="lg">
                <Link href={isPreview ? '/design-preview?screen=workspace' : '/study'}>
                  {isPreview ? 'Explore the workspace preview' : 'Open study library'}{' '}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </section>
        </div>
      </main>
      {isPreview && <ProductFooter />}
    </>
  );
}
