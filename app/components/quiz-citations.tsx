import type { IQuizCitation } from '@/lib/quiz-contract';

export default function QuizCitations({ citations }: { citations: IQuizCitation[] }) {
  return (
    <ul className="list-disc pl-5">
      {citations.map((citation, index) => (
        <li key={`${citation.sourceId}:${citation.position}:${index}`}>
          <strong>{citation.sourceTitle} · {citation.label}</strong>
          <p className="text-ward-muted">
            {citation.evidenceType === 'visual' && 'Visual interpretation · '}
            {citation.evidence}
          </p>
        </li>
      ))}
    </ul>
  );
}
