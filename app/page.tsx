import { Activity, BookOpen, ClipboardPlus, Stethoscope } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import wardArtwork from '../public/sample-ward.webp';

export default function HomePage() {
  return (
    <>
      <header className="topbar">
        <Link className="brand" href="/"><Activity aria-hidden="true" /> Ward Rounds</Link>
        <Link className="toplink" href="/study">Study library</Link>
      </header>
      <main className="home" id="main">
        <section className="hero">
          <div>
            <p className="eyebrow"><Stethoscope aria-hidden="true" /> Nursing exam practice</p>
            <h1>Ready for rounds?</h1>
            <p className="intro">
              Practice thinking through patient cases, learn from each answer, and come back
              stronger for the next round.
            </p>
            <Link className="primary" href="/sample">Play sample ward</Link>
          </div>
          <Image className="ward-art" src={wardArtwork} alt="" preload unoptimized />
        </section>
        <section className="overview" aria-labelledby="sample-heading">
          <div>
            <p className="eyebrow">Practice ward</p>
            <h2 id="sample-heading">First shift</h2>
            <p>Three questions on recognizing cues and choosing what to assess first.</p>
          </div>
          <div className="details">
            <span><ClipboardPlus aria-hidden="true" /> 3 questions</span>
            <span><BookOpen aria-hidden="true" /> Explanations after each answer</span>
          </div>
        </section>
      </main>
    </>
  );
}
