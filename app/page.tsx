import { ArrowRight, BookOpen, ClipboardPlus, FileUp, Stethoscope } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { SiteHeader } from './components/site-header';
import { Button } from './components/ui/button';
import { Card, CardContent } from './components/ui/card';
import wardArtwork from '../public/sample-ward.webp';

export const metadata: Metadata = {
  title: { absolute: 'Nursing and medical exam practice | Ward Rounds' },
  description: 'Turn slides, notes, and readings into replayable patient cases with explanations, '
    + 'source citations, and a personalized study plan.',
  alternates: { canonical: '/' },
};

const workflow = [
  { title: 'Add your course materials', Icon: FileUp,
    detail: 'Upload lecture slides and PDFs, or paste your notes and learning objectives.' },
  { title: 'Practice in a ward', Icon: ClipboardPlus,
    detail: 'Work through patient cases at your chosen difficulty. Replay a ward as often as you like.' },
  { title: 'Review and plan', Icon: BookOpen,
    detail: 'Read the rationale and source after each answer. Use your results to plan what to study next.' },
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
            <h1>Turn your class notes into patient cases</h1>
            <p className="intro">
              Ward Rounds builds practice quizzes from your course material. Make clinical decisions,
              see why each answer works, and find the topics worth another round.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild className="min-h-11">
                <Link href="/study">Open study library <ArrowRight aria-hidden="true" /></Link>
              </Button>
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/sample">Play sample ward</Link>
              </Button>
            </div>
          </div>
          <Image className="ward-art" src={wardArtwork} alt="" preload unoptimized />
        </section>
        <section className="mt-5 grid items-stretch gap-3 md:grid-cols-3"
          aria-label="How Ward Rounds works">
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
      </main>
    </>
  );
}
