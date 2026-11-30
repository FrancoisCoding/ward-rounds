import { ArrowRight, BookOpen, ClipboardPlus, Stethoscope } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { SiteHeader } from './components/site-header';
import { Badge } from './components/ui/badge';
import { Button } from './components/ui/button';
import { Card, CardContent } from './components/ui/card';
import wardArtwork from '../public/sample-ward.webp';

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="home" id="main">
        <section className="hero">
          <div>
            <Badge variant="secondary" className="mb-3 border border-border bg-card px-3 py-1">
              <Stethoscope aria-hidden="true" /> Nursing exam practice
            </Badge>
            <h1>Ready for rounds?</h1>
            <p className="intro">
              Practice thinking through patient cases, learn from each answer, and come back
              stronger for the next round.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild className="min-h-11">
                <Link href="/sample">Play sample ward <ArrowRight aria-hidden="true" /></Link>
              </Button>
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/study">Open study library</Link>
              </Button>
            </div>
          </div>
          <Image className="ward-art" src={wardArtwork} alt="" preload unoptimized />
        </section>
        <Card role="region" className="mt-5" aria-labelledby="sample-heading">
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow">Practice ward</p>
            <h2 id="sample-heading">First shift</h2>
            <p>Three questions on recognizing cues and choosing what to assess first.</p>
          </div>
          <div className="details">
            <span><ClipboardPlus aria-hidden="true" /> 3 questions</span>
            <span><BookOpen aria-hidden="true" /> Explanations after each answer</span>
          </div>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
