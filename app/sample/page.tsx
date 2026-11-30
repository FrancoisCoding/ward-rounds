import Image from 'next/image';
import { SiteHeader } from '@/app/components/site-header';
import wardArtwork from '../../public/sample-ward.webp';
import SampleQuiz from './quiz';

export default function SampleWardPage() {
  return (
    <>
      <SiteHeader current="sample" />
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
