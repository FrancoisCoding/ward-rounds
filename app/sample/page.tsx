import type { Metadata } from 'next';
import Image from 'next/image';
import { QuizFocusProvider, QuizSecondary } from '@/app/components/quiz-focus';
import wardArtwork from '../../public/sample-ward.webp';
import SampleQuiz from './quiz';

export const metadata: Metadata = {
  title: { absolute: 'Sample ward | Ward Rounds' },
  description: 'Try a free patient case, practice nursing exam questions, and review each answer.',
  alternates: { canonical: '/sample' },
};

export default function SampleWardPage() {
  return (
    <QuizFocusProvider initialFocused current="sample" exitHref="/study" exitLabel="Exit sample">
      <main className="practice practice-wide dot-grid" id="main">
        <div className="practice-heading">
          <div>
            <p className="pixel-label mb-1.5">Sample ward</p>
            <h1>First shift</h1>
          </div>
          <QuizSecondary>
            <Image className="ward-art" src={wardArtwork} alt="" unoptimized />
          </QuizSecondary>
        </div>
        <p className="text-muted-foreground">
          Try two standalone questions, then a complete three-stage patient case. Case explanations
          appear after your final decision. This fictional sample is practice, not clinical
          guidance.
        </p>
        <SampleQuiz />
      </main>
    </QuizFocusProvider>
  );
}
