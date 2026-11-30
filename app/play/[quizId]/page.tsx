import { redirect } from 'next/navigation';
import { soloUrl } from '@/lib/solo-url';

export default async function PlayPage({ params, searchParams }: {
  params: Promise<{ quizId: string }>;
  searchParams: Promise<{ attempt?: string }>;
}) {
  const [{ quizId }, { attempt }] = await Promise.all([params, searchParams]);
  redirect(soloUrl(quizId, typeof attempt === 'string' ? attempt : undefined));
}
