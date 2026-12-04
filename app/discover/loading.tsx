import { PageLoading } from '@/app/components/content-loading';

/** Keep the discovery grid visible while a search or filter request resolves. */
export default function LoadingDiscovery() {
  return <PageLoading label="Loading quizzes" layout="cards" />;
}
