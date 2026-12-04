import type { Metadata } from 'next';
import { ProductHome } from './components/product-home';

export const metadata: Metadata = {
  title: { absolute: 'Nursing and medical exam practice | Ward Rounds' },
  description:
    'Turn slides, notes, and readings into replayable quizzes and flashcards with ' +
    'source-backed explanations, progress tracking, and a personalized study plan.',
  alternates: { canonical: '/' },
};

/** Introduce source-grounded practice through the reviewed product-led homepage. */
export default function HomePage() {
  return <ProductHome />;
}
