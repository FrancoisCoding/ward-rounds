import {
  Activity,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  FileText,
  Layers,
} from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/app/components/ui/button';
import { copyrightOwner, trustPages } from '@/lib/trust-content';
import { sampleQuestions } from '@/app/sample/questions';
import { previewUrl } from './preview-data';

/** Keep the existing identity recognizable while reducing decorative navigation chrome. */
export function PreviewBrand() {
  return (
    <Link href="/design-preview" className="preview-brand">
      <span className="preview-brand-mark">
        <Activity className="size-5" aria-hidden="true" />
      </span>
      Ward Rounds
    </Link>
  );
}

/** Show authored sample content, rather than inventing a result or student testimonial. */
function ProductPreview() {
  const question = sampleQuestions[0];
  return (
    <figure className="preview-demo" aria-label="Sample ward product preview">
      <figcaption className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 text-xs">
        <span className="font-semibold">
          First shift{' '}
          <span className="font-normal text-muted-foreground">/ Priority assessment</span>
        </span>
        <span className="text-primary">Sample ward</span>
      </figcaption>
      <div className="grid gap-5 p-5 sm:p-6">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Question 1 of 5</span>
          <span>Multiple choice</span>
        </div>
        <div className="h-1 rounded-full bg-muted">
          <div className="h-full w-1/5 rounded-full bg-primary" />
        </div>
        <h2 className="text-xl! leading-snug!">{question.prompt}</h2>
        <div className="grid gap-2">
          {question.choices.slice(0, 3).map((choice, index) => (
            <div
              key={choice.id}
              className={'preview-demo-answer' + (index === 0 ? ' is-selected' : '')}
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-full border border-border text-xs">
                {index === 0 ? (
                  <Check className="size-3" aria-hidden="true" />
                ) : (
                  String.fromCharCode(65 + index)
                )}
              </span>
              <span>{choice.text}</span>
            </div>
          ))}
        </div>
        <div className="rounded-lg bg-muted p-4">
          <p className="mb-1! text-xs font-bold text-primary">Why this comes first</p>
          <p className="text-sm leading-relaxed">{question.rationale}</p>
          <p className="mt-3! text-xs text-muted-foreground">Sample lesson · Priority assessment</p>
        </div>
        <p className="text-xs text-muted-foreground">
          Example answer shown. Try the sample to answer for yourself.
        </p>
      </div>
    </figure>
  );
}

/** Present the approved policy destinations in a quieter, deliberately composed footer. */
export function PreviewFooter() {
  return (
    <footer className="preview-footer">
      <div className="preview-container grid gap-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-sm">
            <p className="text-lg font-medium">A little more ready for your next shift.</p>
            <p className="mt-2! text-sm text-white/80">
              Practice with your material. Understand the decisions behind each answer.
            </p>
          </div>
          <Button asChild variant="secondary">
            <Link href="/sample">
              Try the sample ward <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
        <p className="preview-footer-wordmark" aria-hidden="true">
          Ward Rounds.
        </p>
        <nav aria-label="Policies and support" className="flex flex-wrap gap-x-6 text-xs">
          <Link href="/trust">Trust Center</Link>
          {trustPages.map((page) => (
            <Link href={'/trust/' + page.slug} key={page.slug}>
              {page.title}
            </Link>
          ))}
        </nav>
        <p className="text-xs text-white/75">
          © {new Date().getFullYear()} {copyrightOwner}
        </p>
      </div>
    </footer>
  );
}

/** Preview a product-led homepage with varied composition and one dominant next action. */
export function HomePreview() {
  return (
    <>
      <header className="preview-container preview-header">
        <PreviewBrand />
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
      <main id="main">
        <div className="preview-container">
          <section className="preview-hero" aria-labelledby="preview-home-title">
            <div className="grid gap-6">
              <p className="preview-kicker text-primary">Made for the way you study medicine</p>
              <h1 id="preview-home-title">
                Study your notes.
                <br />
                Think like a clinician.
              </h1>
              <p className="max-w-lg text-base leading-relaxed text-muted-foreground">
                Turn your lecture slides, notes, and readings into practice that asks you to think.
                Patient cases, quizzes, and flashcards. All grounded in your course material.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <Button asChild className="px-5">
                  <Link href="/study">
                    Open study library <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
                <Link
                  href="/sample"
                  className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
                >
                  Try a sample ward <ChevronRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
              <p className="text-xs text-muted-foreground">
                For nursing and medical students. Your uploaded materials stay private.
              </p>
            </div>
            <ProductPreview />
          </section>
          <section className="preview-workflow" aria-label="How Ward Rounds works">
            {[
              [
                '01',
                'Bring what you’re studying',
                'Upload a lecture deck, add a PDF, or paste your notes and objectives.',
              ],
              [
                '02',
                'Put your knowledge to work',
                'Answer clinical questions and linked patient cases in replayable wards.',
              ],
              [
                '03',
                'Know what to revisit',
                'Review the rationale, return to your sources, and focus your next session.',
              ],
            ].map(([number, title, detail]) => (
              <div key={number} className="grid gap-3">
                <p className="preview-kicker text-muted-foreground">{number} / The process</p>
                <h2 className="text-xl!">{title}</h2>
                <p className="text-sm text-muted-foreground">{detail}</p>
              </div>
            ))}
          </section>
          <section className="preview-feature" aria-labelledby="preview-review-title">
            <div className="grid gap-5 max-w-lg">
              <p className="preview-kicker text-primary">Understanding over answer memorizing</p>
              <h2 id="preview-review-title" className="text-3xl! sm:text-4xl!">
                The answer matters.
                <br />
                So does the why.
              </h2>
              <p className="text-muted-foreground">
                Work through a patient’s cues, choose your next action, then connect the decision to
                its rationale. Partial credit shows exactly what you earned and what you missed.
              </p>
              <Link
                href="/sample"
                className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
              >
                Step into the sample ward <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
            <div className="grid gap-0 divide-y divide-border border-y border-border">
              {[
                {
                  Icon: BookOpen,
                  title: 'Recall it. Reveal it. Review it.',
                  detail:
                    'Large flip cards and spaced repetition make vocabulary part of your study rhythm.',
                },
                {
                  Icon: Layers,
                  title: 'Make the next round count.',
                  detail: 'Replay a quiz, review weak areas, and see your progress in context.',
                },
                {
                  Icon: FileText,
                  title: 'Stay connected to your sources.',
                  detail:
                    'Explanations point back to the material you provided, with slide and page references.',
                },
              ].map(({ Icon, title, detail }) => (
                <div key={title} className="flex gap-4 py-6">
                  <Icon className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
                  <div className="grid gap-2">
                    <h3>{title}</h3>
                    <p className="text-sm text-muted-foreground">{detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
          <section
            className="mb-12! flex flex-col items-start justify-between gap-6 rounded-xl bg-ward-mint p-6 sm:flex-row sm:items-center sm:p-8"
            aria-label="Preview the study workspace"
          >
            <div className="grid gap-2">
              <h2>A calmer place to keep your study moving.</h2>
              <p className="text-sm text-muted-foreground">
                One workspace for your material, practice, and next steps.
              </p>
            </div>
            <Button asChild variant="outline" className="shrink-0">
              <Link href={previewUrl('overview')}>
                Explore the workspace preview <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </section>
        </div>
      </main>
      <PreviewFooter />
    </>
  );
}
