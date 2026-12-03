import {
  ArrowRight,
  BookOpen,
  ClipboardPlus,
  FileUp,
  Layers,
  ShieldCheck,
  Stethoscope,
  Trophy,
} from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { SiteHeader } from './components/site-header';
import { MedicalAccent } from './components/medical-accent';
import { Button } from './components/ui/button';
import { Card, CardContent } from './components/ui/card';
import wardArtwork from '../public/sample-ward.webp';

export const metadata: Metadata = {
  title: { absolute: 'Nursing and medical exam practice | Ward Rounds' },
  description:
    'Turn slides, notes, and readings into replayable quizzes and flashcards with ' +
    'source-backed explanations, progress tracking, and a personalized study plan.',
  alternates: { canonical: '/' },
};

const workflow = [
  {
    title: 'Add your course materials',
    Icon: FileUp,
    detail: 'Upload lecture slides and PDFs, or paste your notes and learning objectives.',
  },
  {
    title: 'Practice in a ward',
    Icon: ClipboardPlus,
    detail:
      'Choose your reasoning difficulty and practice varied question formats in replayable wards.',
  },
  {
    title: 'Review and plan',
    Icon: BookOpen,
    detail:
      'Review explanations and sources after standalone answers or a complete patient case. Build your next study plan from your results.',
  },
];

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="home" id="main">
        <section className="hero">
          <div>
            <p className="mb-2 flex items-center gap-2 font-bold text-primary">
              <Stethoscope aria-hidden="true" /> Nursing and medical exam practice
            </p>
            <h1>Your notes. Your next great study session.</h1>
            <p className="intro">
              Turn course slides, PDFs, and notes into replayable quizzes and vocabulary flashcards.
              Practice clinical decisions, understand your mistakes, and follow a study plan built
              around the topics that need another round.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild className="min-h-11">
                <Link href="/study">
                  Open study library <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/sample">Play sample ward</Link>
              </Button>
            </div>
            <Link
              href="/discover"
              className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4"
            >
              Discover community quizzes <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
          <div>
            <Image className="ward-art" src={wardArtwork} alt="" preload unoptimized />
            <MedicalAccent />
          </div>
        </section>
        <section
          className="mt-5 grid items-stretch gap-3 md:grid-cols-3"
          aria-label="How Ward Rounds works"
        >
          {workflow.map(({ title, detail, Icon }) => (
            <Card key={title}>
              <CardContent>
                <Icon aria-hidden="true" className="mb-2 text-primary" />
                <h2 className="text-xl">{title}</h2>
                <p className="m-0 text-muted-foreground">{detail}</p>
              </CardContent>
            </Card>
          ))}
        </section>
        <section className="mt-8 grid gap-4 lg:grid-cols-2" aria-label="Ways to practice">
          <Card>
            <CardContent>
              <ClipboardPlus aria-hidden="true" className="mb-3 text-primary" />
              <h2 className="text-2xl">Think through the patient, one decision at a time</h2>
              <p className="text-muted-foreground">
                Medium and hard quizzes include a three-stage patient case when your sources support
                it. Read the chart, choose your priority action, identify the diagnosis, and plan
                continued care. Get the full case review after the final decision.
              </p>
              <ol className="m-0 grid list-none gap-2 p-0 sm:grid-cols-3">
                {['1. Priority action', '2. Diagnosis', '3. Continued care'].map((stage) => (
                  <li key={stage} className="rounded-lg bg-muted p-3 text-sm font-semibold">
                    {stage}
                  </li>
                ))}
              </ol>
              <p className="mb-0 text-sm text-muted-foreground">
                Multiple choice, select-all, dropdowns, and bow-tie questions test how you apply
                concepts. Clear partial-credit breakdowns show what you earned and what to revisit.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <Layers aria-hidden="true" className="mb-3 text-primary" />
              <h2 className="text-2xl">Recall it. Flip it. Make it stick.</h2>
              <p className="text-muted-foreground">
                Generate vocabulary cards from your material. Try recalling the answer, flip the
                card, then rate your recall with Again, Hard, Good, or Easy. Spaced repetition
                schedules what comes next.
              </p>
              <div className="rounded-xl border border-primary/20 bg-ward-mint p-5 text-center">
                <p className="m-0 text-xs font-bold uppercase tracking-wide text-primary">
                  Flashcard example
                </p>
                <p className="my-2 text-xl font-semibold">What does tachycardia mean?</p>
                <p className="m-0 text-sm text-muted-foreground">Recall first → flip to reveal</p>
              </div>
              <p className="mb-0 text-sm text-muted-foreground">
                Browse the whole deck without changing your schedule. Edit cards, review source
                coverage, or export notes in an Anki-compatible format from Deck options.
              </p>
            </CardContent>
          </Card>
        </section>
        <section className="mt-8" aria-labelledby="study-momentum">
          <h2 id="study-momentum" className="text-2xl">
            Keep your study momentum
          </h2>
          <div className="grid gap-3 md:grid-cols-3">
            {[
              {
                title: 'See your next step',
                Icon: BookOpen,
                detail:
                  'Track progress and weak areas, revisit source-backed rationales, and use your personalized study plan to focus the next session.',
              },
              {
                title: 'Make another round count',
                Icon: Trophy,
                detail:
                  'Replay quizzes, track points and count-up timing, and compare quiz high scores. Optional game music and answer sounds are yours to switch off.',
              },
              {
                title: 'Learn with the community',
                Icon: Stethoscope,
                detail:
                  'Search public quizzes, explore weekly and monthly Featured picks, and like or discuss a quiz before taking it.',
              },
            ].map(({ title, Icon, detail }) => (
              <Card key={title}>
                <CardContent>
                  <Icon aria-hidden="true" className="mb-2 text-primary" />
                  <h3 className="text-lg">{title}</h3>
                  <p className="mb-0 text-muted-foreground">{detail}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
        <aside className="my-8 flex items-start gap-3 rounded-xl border border-border bg-muted p-4">
          <ShieldCheck aria-hidden="true" className="mt-1 shrink-0 text-primary" />
          <div>
            <h2 className="m-0 text-lg">Your material stays private</h2>
            <p className="mb-0 text-sm text-muted-foreground">
              Choose which sources to study. Materials and new quizzes are private by default;
              creators can choose to publish a reviewed quiz without sharing their source uploads.
              Check generated content against your course materials as you study.
            </p>
          </div>
        </aside>
      </main>
    </>
  );
}
