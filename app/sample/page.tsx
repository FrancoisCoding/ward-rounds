import { Activity } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import wardArtwork from '../../public/sample-ward.webp';
import SampleQuiz from './quiz';

export default function SampleWardPage() {
  return (
    <>
      <header className="topbar">
        <Link className="brand" href="/"><Activity aria-hidden="true" /> Ward Rounds</Link>
        <Link className="toplink" href="/">Home</Link>
      </header>
      <main className="practice" id="main">
        <div className="practice-heading">
          <div>
            <p className="eyebrow">Sample ward</p>
            <h1>First shift</h1>
          </div>
          <Image className="ward-art" src={wardArtwork} alt="" unoptimized />
        </div>
        <SampleQuiz />
      </main>
    </>
  );
}
